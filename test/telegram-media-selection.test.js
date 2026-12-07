const assert = require('node:assert/strict');
const test = require('node:test');
const createMediaSelectionStore = require('../services/telegram-media-selection');

const items = [
  { type: 'movie', title: 'Первый фильм' },
  { type: 'movie', title: 'Второй фильм' }
];

test('media selection validates the Telegram account and asks for a rating', async () => {
  const store = createMediaSelectionStore();
  const key = store.save(42, 17, 5, items);
  const saveMedia = async () => assert.fail('Must not save before choosing a rating');

  assert.deepEqual(await store.handleCallback(key, 6, 'media_pick:0', saveMedia), { status: 'expired' });
  assert.deepEqual(await store.handleCallback(key, 5, 'media_pick:1', saveMedia), {
    status: 'rating',
    item: items[1]
  });
});

test('media selection saves the chosen item and rating once', async () => {
  const store = createMediaSelectionStore();
  const key = store.save(42, 17, 5, items);
  const saved = [];
  const saveMedia = async (item, rating) => saved.push({ item, rating });

  await store.handleCallback(key, 5, 'media_pick:0', saveMedia);
  assert.deepEqual(await store.handleCallback(key, 5, 'media_rate:4', saveMedia), {
    status: 'saved',
    item: items[0],
    rating: 4
  });
  assert.deepEqual(saved, [{ item: items[0], rating: 4 }]);
  assert.equal(await store.handleCallback(key, 5, 'media_rate:4', saveMedia).then((result) => result.status), 'expired');
});

test('media selection expires and can be cancelled', async () => {
  let now = 100;
  const store = createMediaSelectionStore({ ttl: 50, now: () => now });
  const key = store.save(42, 17, 5, items);
  assert.equal((await store.handleCallback(key, 5, 'media_cancel', async () => {})).status, 'cancelled');

  store.save(42, 18, 5, items);
  now = 151;
  assert.equal(store.get('42:18'), null);
});

test('a failed media save can be retried without losing the selection', async () => {
  const store = createMediaSelectionStore();
  const key = store.save(42, 17, 5, items);
  await store.handleCallback(key, 5, 'media_pick:0', async () => {});

  await assert.rejects(store.handleCallback(key, 5, 'media_rate:none', async () => {
    throw new Error('database unavailable');
  }), /database unavailable/);

  const saved = await store.handleCallback(key, 5, 'media_rate:none', async () => {});
  assert.equal(saved.status, 'saved');
  assert.equal(saved.rating, null);
});
