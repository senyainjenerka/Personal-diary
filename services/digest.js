const { Op } = require('sequelize');
const { Entry } = require('../models');

function getPeriodRange(period, now = new Date()) {
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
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
  for (const entry of entries) {
    if (entry.diary) diaryCounts.set(entry.diary.name, (diaryCounts.get(entry.diary.name) || 0) + 1);
    for (const tag of entry.tags) tagCounts.set(tag.name, (tagCounts.get(tag.name) || 0) + 1);
    if (entry.mood) moods[entry.mood] = (moods[entry.mood] || 0) + 1;
  }

  const topDiaries = [...diaryCounts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
  const topTags = [...tagCounts].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count).slice(0, 5);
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
    moods,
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
    include: [{ association: 'diary' }, { association: 'tags' }],
    order: [['date', 'ASC']]
  });
  return summarizeEntries(entries, period, range);
}

module.exports = { getDigest, getPeriodRange, summarizeEntries };
