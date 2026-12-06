const assert = require('node:assert/strict');
const test = require('node:test');
const prompts = require('../data/reflectionPrompts');
const { choosePrompt } = require('../services/reflection-question');
const { getPeriodRange, summarizeEntries } = require('../services/digest');
const { getEntryDateBounds, isEntryDateAllowed } = require('../services/entry-date');
const { parseTelegramEntryInput } = require('../services/telegram-entry-input');
const { Entry } = require('../models');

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
    { date: '2026-11-23', diary: { name: 'Идеи' }, tags: [{ name: 'планы' }], mood: 'calm' },
    { date: '2026-11-23', diary: { name: 'Идеи' }, tags: [{ name: 'планы' }], mood: 'happy' },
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

test('entries use Sequelize soft deletion', () => {
  assert.equal(Entry.options.paranoid, true);
});
