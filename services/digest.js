const { Op } = require('sequelize');
const { Entry } = require('../models');
const { getEntryDateBounds } = require('./entry-date');

function getPeriodRange(period, now = new Date()) {
  const end = new Date(`${getEntryDateBounds(now).max}T00:00:00.000Z`);
  const start = new Date(end);
  if (period === 'week') {
    const daysSinceMonday = (end.getUTCDay() + 6) % 7;
    start.setUTCDate(start.getUTCDate() - daysSinceMonday);
  } else {
    start.setUTCDate(1);
  }
  return {
    from: start.toISOString().slice(0, 10),
    to: end.toISOString().slice(0, 10)
  };
}

function summarizeEntries(entries, period, range) {
  const diaryCounts = new Map();
  const tagCounts = new Map();
  const moods = {};
  const entriesByDate = new Map();
  const mediaCounts = { movie: 0, book: 0, track: 0 };
  for (const entry of entries) {
    if (entry.diary) diaryCounts.set(entry.diary.name, (diaryCounts.get(entry.diary.name) || 0) + 1);
    for (const tag of entry.tags) tagCounts.set(tag.name, (tagCounts.get(tag.name) || 0) + 1);
    if (entry.mood) moods[entry.mood] = (moods[entry.mood] || 0) + 1;
    const date = String(entry.date).slice(0, 10);
    entriesByDate.set(date, (entriesByDate.get(date) || 0) + 1);
    for (const item of entry.mediaItems || []) {
      if (Object.hasOwn(mediaCounts, item.type)) mediaCounts[item.type] += 1;
    }
  }

  const topDiaries = [...diaryCounts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
  const allTags = [...tagCounts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
  const topTags = allTags.slice(0, 5);
  const dailyCounts = [];
  const dateCursor = new Date(`${range.from}T00:00:00.000Z`);
  const dateEnd = new Date(`${range.to}T00:00:00.000Z`);
  while (dateCursor <= dateEnd) {
    const date = dateCursor.toISOString().slice(0, 10);
    dailyCounts.push({ date, count: entriesByDate.get(date) || 0 });
    dateCursor.setUTCDate(dateCursor.getUTCDate() + 1);
  }
  const periodName = period === 'week' ? 'неделю' : 'месяц';
  const mostUsedDiary = topDiaries[0]?.name;
  const summary = entries.length === 0
    ? `За ${periodName} (${range.from} — ${range.to}) записей пока нет.`
    : `За ${periodName} (${range.from} — ${range.to}) создано записей: ${entries.length}.` +
      (mostUsedDiary ? ` Чаще всего вы писали в дневнике «${mostUsedDiary}».` : '');

  return {
    period,
    ...range,
    count: entries.length,
    diaries: topDiaries,
    tags: topTags,
    tagCount: allTags.length,
    moods,
    dailyCounts,
    mediaCounts,
    summary
  };
}

async function getDigest(userId, period = 'week', now = new Date()) {
  if (period !== 'week' && period !== 'month') {
    throw new TypeError('Period must be week or month');
  }
  const range = getPeriodRange(period, now);
  const entries = await Entry.findAll({
    where: { userId, date: { [Op.between]: [range.from, range.to] } },
    include: [{ association: 'diary' }, { association: 'tags' }, { association: 'mediaItems' }],
    order: [['date', 'ASC']]
  });
  return summarizeEntries(entries, period, range);
}

module.exports = { getDigest, getPeriodRange, summarizeEntries };
