const assert = require('node:assert/strict');
const test = require('node:test');
const MongoEntry = require('../models/mongo-entry.model');

test('Mongo diary entry validates embedded tags, photos, and comments', () => {
  const entry = new MongoEntry({
    userId: '42',
    title: ' Вечерняя прогулка ',
    content: 'Тихий маршрут.',
    tags: ['прогулка', 'личное'],
    photos: [{ url: '/uploads/walk.jpg', caption: 'Парк' }],
    comments: [{ author: 'diary@example.test', content: 'Красиво!' }],
  });

  assert.equal(entry.validateSync(), undefined);
  assert.equal(entry.title, 'Вечерняя прогулка');
  assert.deepEqual(entry.tags, ['прогулка', 'личное']);
  assert.equal(entry.photos[0].url, '/uploads/walk.jpg');
  assert.ok(entry.comments[0]._id);
  assert.equal(entry.photos[0]._id, undefined);
});

test('Mongo diary entry requires an owner, title, and content', () => {
  const entry = new MongoEntry({ tags: ['личное'] });
  const error = entry.validateSync();

  assert.ok(error);
  assert.ok(error.errors.userId);
  assert.ok(error.errors.title);
  assert.ok(error.errors.content);
});

test('Mongo diary model exposes its owner query and embedded-comment method', () => {
  const entry = new MongoEntry({ userId: '42', title: 'Запись', content: 'Текст' });
  let saved = false;
  entry.save = async () => {
    saved = true;
    return entry;
  };

  return entry.addComment('diary@example.test', 'Вложенный комментарий').then(() => {
    assert.equal(saved, true);
    assert.equal(entry.comments.length, 1);
    assert.equal(entry.comments[0].content, 'Вложенный комментарий');
    assert.equal(typeof MongoEntry.findByOwner, 'function');
    const ownerQuery = MongoEntry.findByOwner('42', { tags: 'личное' });
    assert.deepEqual(ownerQuery.getFilter(), { userId: '42', tags: 'личное' });
  });
});
