const assert = require('node:assert/strict');
const test = require('node:test');
const jwt = require('jsonwebtoken');
const { getEntryDateBounds } = require('../services/entry-date');
const app = require('../server');

test('GET /health responds with an OK status', async (context) => {
  const server = app.listen(0, '127.0.0.1');
  context.after(() => new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  }));
  await new Promise((resolve) => server.once('listening', resolve));

  const response = await fetch(`http://127.0.0.1:${server.address().port}/health`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: 'ok' });
});

test('Mongo activity degrades cleanly and the old Mongo entry route is removed', async (context) => {
  process.env.JWT_SECRET ||= 'test-secret';
  const token = jwt.sign({ id: 1, email: 'test@example.com' }, process.env.JWT_SECRET);
  const server = app.listen(0, '127.0.0.1');
  context.after(() => new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  }));
  await new Promise((resolve) => server.once('listening', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  const activityResponse = await fetch(`${baseUrl}/activity`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  assert.equal(activityResponse.status, 503);
  assert.match((await activityResponse.json()).error, /MongoDB/);

  const oldRouteResponse = await fetch(`${baseUrl}/mongo/entries`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  assert.equal(oldRouteResponse.status, 404);

  const invalidMonthResponse = await fetch(`${baseUrl}/entries/stats?month=2026-13`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  assert.equal(invalidMonthResponse.status, 400);

  const tomorrow = new Date(`${getEntryDateBounds().max}T00:00:00.000Z`);
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  const futureEntryResponse = await fetch(`${baseUrl}/entries`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      title: 'Будущая запись',
      content: 'Не должна сохраниться',
      date: tomorrow.toISOString().slice(0, 10)
    })
  });
  assert.equal(futureEntryResponse.status, 400);

  const oldEntryResponse = await fetch(`${baseUrl}/entries`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      title: 'Слишком старая запись',
      content: 'Не должна сохраниться',
      date: '1900-01-01'
    })
  });
  assert.equal(oldEntryResponse.status, 400);

  const invalidMediaTypeResponse = await fetch(`${baseUrl}/media/search?type=series&q=test`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  assert.equal(invalidMediaTypeResponse.status, 400);

  const invalidLibraryTypeResponse = await fetch(`${baseUrl}/media/library?type=series`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  assert.equal(invalidLibraryTypeResponse.status, 400);

  const invalidMediaItemResponse = await fetch(`${baseUrl}/entries`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      title: 'Проверка медиа',
      content: 'Проверка валидации типа',
      mediaItems: [{ type: 'series', title: 'Недопустимый тип' }]
    })
  });
  assert.equal(invalidMediaItemResponse.status, 400);

  const invalidDiaryResponse = await fetch(`${baseUrl}/diaries/not-an-id`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` }
  });
  assert.equal(invalidDiaryResponse.status, 404);
});
