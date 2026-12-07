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
  const mediaItems = [];
  const subtitleCounts = new Map();
  for (const entry of entries) {
    if (entry.diary) diaryCounts.set(entry.diary.name, (diaryCounts.get(entry.diary.name) || 0) + 1);
    for (const tag of entry.tags) tagCounts.set(tag.name, (tagCounts.get(tag.name) || 0) + 1);
    if (entry.mood) moods[entry.mood] = (moods[entry.mood] || 0) + 1;
    const date = String(entry.date).slice(0, 10);
    entriesByDate.set(date, (entriesByDate.get(date) || 0) + 1);
    for (const item of entry.mediaItems ?? []) {
      if (!Object.hasOwn(mediaCounts, item.type)) continue;
      mediaCounts[item.type] += 1;
      mediaItems.push({
        type: item.type,
        title: item.title,
        subtitle: item.subtitle,
        coverUrl: item.coverUrl,
        rating: item.rating,
        entryDate: date
      });
      if (item.subtitle) subtitleCounts.set(item.subtitle, (subtitleCounts.get(item.subtitle) || 0) + 1);
    }
  }

  const ratedItems = mediaItems.filter((item) => item.rating !== null && item.rating !== undefined && Number.isFinite(Number(item.rating)));
  const averageRating = ratedItems.length
    ? Math.round((ratedItems.reduce((sum, item) => sum + Number(item.rating), 0) / ratedItems.length) * 10) / 10
    : null;
  const highlights = [...mediaItems]
    .sort((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0) || b.entryDate.localeCompare(a.entryDate))
    .slice(0, 4)
    .map(({ title, subtitle, type, coverUrl, rating }) => ({ title, subtitle, type, coverUrl, rating }));
  const topSubtitles = [...subtitleCounts]
    .filter(([, count]) => count > 1)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);
  const media = {
    total: mediaItems.length,
    movies: mediaCounts.movie,
    books: mediaCounts.book,
    tracks: mediaCounts.track,
    averageRating,
    highlights,
    topSubtitles
  };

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
  let summary = entries.length === 0
    ? `За ${periodName} (${range.from} — ${range.to}) записей пока нет.`
    : `За ${periodName} (${range.from} — ${range.to}) создано записей: ${entries.length}.` +
      (mostUsedDiary ? ` Чаще всего вы писали в дневнике «${mostUsedDiary}».` : '');
  if (media.total) {
    const categories = [
      media.movies && `фильмов — ${media.movies}`,
      media.books && `книг — ${media.books}`,
      media.tracks && `треков — ${media.tracks}`
    ].filter(Boolean);
    summary += ` В медиатеке отмечено: ${categories.join(', ')}.`;
  }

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
    media,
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
