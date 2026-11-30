const assert = require('node:assert/strict');
const test = require('node:test');
const createMediaGroupBuffer = require('../services/telegram-media-groups');

test('Telegram media messages in the same album are flushed as one group', async () => {
  const savedGroups = [];
  const buffer = createMediaGroupBuffer({
    onFlush: async (messages) => savedGroups.push(messages),
    onError: (error) => { throw error; }
  });

  buffer.add('chat-1:album-1', { message_id: 1 });
  buffer.add('chat-1:album-1', { message_id: 2 });
  buffer.add('chat-1:album-1', { message_id: 3 });
  await buffer.flushAll();

  assert.deepEqual(savedGroups, [[
    { message_id: 1 },
    { message_id: 2 },
    { message_id: 3 }
  ]]);
});

test('separate Telegram media groups are saved independently', async () => {
  const savedGroups = [];
  const buffer = createMediaGroupBuffer({
    onFlush: async (messages) => savedGroups.push(messages),
    onError: (error) => { throw error; }
  });

  buffer.add('chat-1:album-1', { message_id: 1 });
  buffer.add('chat-1:album-2', { message_id: 2 });
  await buffer.flushAll();

  assert.deepEqual(savedGroups, [[{ message_id: 1 }], [{ message_id: 2 }]]);
});
