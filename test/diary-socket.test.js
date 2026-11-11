const assert = require('node:assert/strict');
const http = require('node:http');
const { createRequire } = require('node:module');
const path = require('node:path');
const test = require('node:test');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET ||= 'diary-socket-test-secret';

const createDiarySocket = require('../realtime/diary-socket');
const emitEntryEvent = require('../realtime/entry-events');
const clientRequire = createRequire(path.join(__dirname, '../client/package.json'));
const { io: connectSocket } = clientRequire('socket.io-client');

function waitFor(socket, event, timeout = 2000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for "${event}"`)), timeout);
    socket.once(event, (payload) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

function createClient(url, token) {
  return connectSocket(url, {
    autoConnect: false,
    auth: token ? { token } : {},
    reconnection: false,
    transports: ['websocket'],
  });
}

test('Socket.IO authenticates users, isolates rooms, excludes the source session, and tracks sessions', async (context) => {
  const httpServer = http.createServer();
  const io = createDiarySocket(httpServer, ['http://localhost:5173']);
  const clients = [];
  context.after(async () => {
    clients.forEach((client) => client.disconnect());
    await new Promise((resolve) => io.close(resolve));
  });

  await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${httpServer.address().port}`;

  const unauthenticated = createClient(url);
  clients.push(unauthenticated);
  const missingTokenError = waitFor(unauthenticated, 'connect_error');
  unauthenticated.connect();
  assert.match((await missingTokenError).message, /Authentication required/);

  const invalidToken = createClient(url, 'not-a-jwt');
  clients.push(invalidToken);
  const invalidTokenError = waitFor(invalidToken, 'connect_error');
  invalidToken.connect();
  assert.match((await invalidTokenError).message, /Authentication failed/);

  const tokenFor = (id) => jwt.sign({ id, email: `user-${id}@example.test` }, process.env.JWT_SECRET);
  const first = createClient(url, tokenFor(42));
  const second = createClient(url, tokenFor(42));
  const otherUser = createClient(url, tokenFor(84));
  clients.push(first, second, otherUser);

  const firstCount = waitFor(first, 'session:count');
  first.connect();
  assert.deepEqual(await firstCount, { count: 1 });

  const secondCount = waitFor(second, 'session:count');
  const peerConnected = waitFor(first, 'session:connected');
  second.connect();
  assert.deepEqual(await secondCount, { count: 2 });
  assert.deepEqual(await peerConnected, { count: 2 });

  const otherUserCount = waitFor(otherUser, 'session:count');
  otherUser.connect();
  assert.deepEqual(await otherUserCount, { count: 1 });

  const sourceEvents = [];
  const otherUserEvents = [];
  for (const event of ['entry:created', 'entry:updated', 'entry:deleted']) {
    first.on(event, (payload) => sourceEvents.push({ event, payload }));
    otherUser.on(event, (payload) => otherUserEvents.push({ event, payload }));

    const received = waitFor(second, event);
    emitEntryEvent({
      app: { get: () => io },
      user: { id: 42 },
      get: () => first.id,
    }, event, 7);
    assert.deepEqual(await received, { entryId: 7 });
  }
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.deepEqual(sourceEvents, []);
  assert.deepEqual(otherUserEvents, []);

  const sessionDisconnected = waitFor(second, 'session:disconnected');
  first.disconnect();
  assert.deepEqual(await sessionDisconnected, { count: 1 });

  const reconnecting = connectSocket(url, {
    autoConnect: false,
    auth: { token: tokenFor(42) },
    reconnection: true,
    reconnectionDelay: 20,
    reconnectionDelayMax: 50,
    transports: ['websocket'],
  });
  clients.push(reconnecting);
  const reconnectedCount = waitFor(reconnecting, 'session:count');
  const initialConnection = waitFor(reconnecting, 'connect');
  reconnecting.connect();
  await Promise.all([initialConnection, reconnectedCount]);

  const restoredConnection = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Socket.IO did not reconnect')), 2000);
    reconnecting.once('connect', () => {
      clearTimeout(timer);
      resolve();
    });
  });
  reconnecting.io.engine.close();
  await restoredConnection;
});
