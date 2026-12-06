const assert = require('node:assert/strict');
const test = require('node:test');
const prompts = require('../data/reflectionPrompts');
const { choosePrompt } = require('../services/reflection-question');
const { getPeriodRange, summarizeEntries } = require('../services/digest');
const { getEntryDateBounds, isEntryDateAllowed } = require('../services/entry-date');
const { parseTelegramEntryInput } = require('../services/telegram-entry-input');
const { mapItunesResult, mapBookResult, mapKinopoiskResult } = require('../services/media-search');
const { Entry, EntryMedia } = require('../models');

test('reflection question list has 30 to 50 unique prompts and avoids sent questions', () => {
  assert.ok(prompts.length >= 30 && prompts.length <= 50);
  assert.equal(new Set(prompts).size, prompts.length);
  assert.equal(choosePrompt(prompts, 'test-seed'), null);
  assert.equal(choosePrompt([], () => 0), prompts[0]);
  assert.equal(choosePrompt([], 'user-1:2026-11-30'), choosePrompt([], 'user-1:2026-11-30'));
});

test('digest ranges start at Monday for weeks and the first day for months', () => {
  const date = new Date('2026-11-30T12:00:00.000Z');
  assert.deepEqual(getPeriodRange('week', date), { from: '2026-11-30', to: '2026-11-30' });
  assert.deepEqual(getPeriodRange('month', date), { from: '2026-11-01', to: '2026-11-30' });
});

test('digest summary aggregates diary, tag, and mood totals', () => {
  const digest = summarizeEntries([
    { date: '2026-11-23', diary: { name: 'Идеи' }, tags: [{ name: 'планы' }], mood: 'calm', mediaItems: [{ type: 'track' }] },
    { date: '2026-11-23', diary: { name: 'Идеи' }, tags: [{ name: 'планы' }], mood: 'happy', mediaItems: [{ type: 'movie' }, { type: 'book' }] },
    { date: '2026-11-25', diary: { name: 'Учёба' }, tags: [{ name: 'работа' }], mood: 'calm' }
  ], 'week', { from: '2026-11-23', to: '2026-11-29' });

  assert.equal(digest.count, 3);
  assert.deepEqual(digest.diaries[0], { name: 'Идеи', count: 2 });
  assert.deepEqual(digest.tags[0], { name: 'планы', count: 2 });
  assert.deepEqual(digest.moods, { calm: 2, happy: 1 });
  assert.deepEqual(digest.dailyCounts.slice(0, 3), [
    { date: '2026-11-23', count: 2 },
    { date: '2026-11-24', count: 0 },
    { date: '2026-11-25', count: 1 }
  ]);
  assert.equal(digest.tagCount, 2);
  assert.deepEqual(digest.mediaCounts, { movie: 1, book: 1, track: 1 });
});

test('entry dates are limited to today and the previous ten years', () => {
  const now = new Date('2026-12-02T18:00:00.000Z');
  assert.deepEqual(getEntryDateBounds(now), { min: '2016-12-02', max: '2026-12-02' });
  assert.equal(isEntryDateAllowed('2016-12-02', now), true);
  assert.equal(isEntryDateAllowed('2016-12-01', now), false);
  assert.equal(isEntryDateAllowed('2026-12-03', now), false);
  assert.equal(isEntryDateAllowed('1900-01-01', now), false);
  assert.equal(isEntryDateAllowed('2026-02-30', now), false);
  assert.equal(getEntryDateBounds(new Date('2026-12-02T22:00:00.000Z')).max, '2026-12-03');
});

test('Telegram entry text supports optional date, hashtags, and readable content', () => {
  const now = new Date('2026-12-02T18:00:00.000Z');
  assert.deepEqual(parseTelegramEntryInput(
    '/entry 2026-12-01 #учёба #экзамен #учёба Подготовила конспект',
    now
  ), {
    date: '2026-12-01',
    tags: ['учёба', 'экзамен'],
    content: 'Подготовила конспект'
  });
  assert.deepEqual(parseTelegramEntryInput('Прогулка #отдых у моря', now), {
    date: '2026-12-02',
    tags: ['отдых'],
    content: 'Прогулка у моря'
  });
  assert.throws(
    () => parseTelegramEntryInput('/entry 2026-12-03 #планы Завтра', now),
    /Будущие даты недоступны/
  );
  assert.throws(
    () => parseTelegramEntryInput('/entry 1900-01-01 #планы Очень давно', now),
    /Будущие даты недоступны/
  );
});

test('media provider results normalize to the shared media item format', () => {
  assert.deepEqual(mapItunesResult({
    trackId: 42,
    trackName: 'Песня',
    artistName: 'Исполнитель',
    releaseDate: '2024-06-01T00:00:00Z',
    artworkUrl100: 'https://example.test/100x100bb.jpg',
    previewUrl: 'https://example.test/preview.mp3'
  }, 'track'), {
    externalId: '42',
    type: 'track',
    title: 'Песня',
    subtitle: 'Исполнитель',
    year: '2024',
    coverUrl: 'https://example.test/600x600bb.jpg',
    previewUrl: 'https://example.test/preview.mp3'
  });

  assert.deepEqual(mapBookResult({
    id: 'book-1',
    volumeInfo: {
      title: 'Книга',
      authors: ['Автор'],
      publishedDate: '2020-05',
      imageLinks: { thumbnail: 'http://books.test/cover.jpg' }
    }
  }), {
    externalId: 'book-1',
    type: 'book',
    title: 'Книга',
    subtitle: 'Автор',
    year: '2020',
    coverUrl: 'https://books.test/cover.jpg',
    previewUrl: null
  });

  assert.deepEqual(mapKinopoiskResult({
    filmId: 7,
    nameRu: 'Фильм',
    year: 2022,
    posterUrl: 'https://films.test/poster.jpg',
    genres: [{ genre: 'драма' }]
  }), {
    externalId: '7',
    type: 'movie',
    title: 'Фильм',
    subtitle: 'драма',
    year: '2022',
    coverUrl: 'https://films.test/poster.jpg',
    previewUrl: null
  });
});

test('entry media validates supported types and ratings', async () => {
  assert.equal(EntryMedia.getTableName(), 'EntryMedia');
  await assert.rejects(EntryMedia.build({
    entryId: 1,
    type: 'series',
    title: 'Unsupported type'
  }).validate());
  await assert.rejects(EntryMedia.build({
    entryId: 1,
    type: 'movie',
    title: 'Invalid rating',
    rating: 6
  }).validate());
});

test('entries use Sequelize soft deletion', () => {
  assert.equal(Entry.options.paranoid, true);
});
