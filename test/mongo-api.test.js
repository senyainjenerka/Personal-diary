const assert = require('node:assert/strict');
const test = require('node:test');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET ||= 'mongo-api-test-secret';

const app = require('../server');

test('MongoDB CRUD route requires JWT and reports an unconfigured connection', async (context) => {
  const server = app.listen(0, '127.0.0.1');
  context.after(() => new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  }));
  await new Promise((resolve) => server.once('listening', resolve));

  const baseUrl = `http://127.0.0.1:${server.address().port}/mongo/entries`;
  const unauthorized = await fetch(baseUrl);
  assert.equal(unauthorized.status, 401);

  const token = jwt.sign({ id: 42, email: 'diary@example.test' }, process.env.JWT_SECRET);
  const unavailable = await fetch(baseUrl, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(unavailable.status, 503);
  assert.match((await unavailable.json()).error, /MongoDB is not connected/);
});
