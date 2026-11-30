const assert = require('node:assert/strict');
const test = require('node:test');
const prompts = require('../data/reflectionPrompts');
const { choosePrompt } = require('../services/reflection-question');
const { getPeriodRange, summarizeEntries } = require('../services/digest');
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
    { diary: { name: 'Идеи' }, tags: [{ name: 'планы' }], mood: 'calm' },
    { diary: { name: 'Идеи' }, tags: [{ name: 'планы' }], mood: 'happy' },
    { diary: { name: 'Учёба' }, tags: [{ name: 'работа' }], mood: 'calm' }
  ], 'week', { from: '2026-11-23', to: '2026-11-29' });

  assert.equal(digest.count, 3);
  assert.deepEqual(digest.diaries[0], { name: 'Идеи', count: 2 });
  assert.deepEqual(digest.tags[0], { name: 'планы', count: 2 });
  assert.deepEqual(digest.moods, { calm: 2, happy: 1 });
});

test('entries use Sequelize soft deletion', () => {
  assert.equal(Entry.options.paranoid, true);
});
