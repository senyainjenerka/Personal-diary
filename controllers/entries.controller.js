const fs = require('node:fs/promises');
const path = require('node:path');
const { Op, fn, col } = require('sequelize');
const { Entry, Photo, Tag, Diary, EntryRevision, EntryMedia } = require('../models');
const emitEntryEvent = require('../realtime/entry-events');
const logActivity = require('../services/activity-log');
const { getDigest } = require('../services/digest');
const { isEntryDateAllowed, isValidDateOnly, getEntryDateBounds } = require('../services/entry-date');

const uploadDirectory = path.join(__dirname, '..', 'uploads');

function parseId(id) {
  const parsedId = Number(id);
  return Number.isInteger(parsedId) && parsedId > 0 ? parsedId : null;
}

function getEntryDisplayTitle(entry) {
  return entry.title || entry.mediaItems?.[0]?.title || 'Отметка дня';
}

function getMindMapDisplayTitle(entry) {
  if (entry.title) return entry.title;
  const mediaItem = entry.mediaItems?.[0];
  if (!mediaItem) return 'Отметка дня';
  const icon = mediaItem.type === 'movie' ? '🎬' : mediaItem.type === 'book' ? '📚' : '🎵';
  return `${icon} ${mediaItem.title}`;
}

function validateEntryData(data, partial = false) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return 'Request body must be a JSON object';
  }

  const hasMediaItems = Array.isArray(data.mediaItems) && data.mediaItems.length > 0;
  const requiresText = !partial && !hasMediaItems;

  if (data.title !== undefined && typeof data.title !== 'string') {
    return 'Field "title" must be a string';
  }
  if (requiresText && (typeof data.title !== 'string' || data.title.trim() === '')) {
    return 'Field "title" is required and must be a non-empty string';
  }

  if (data.content !== undefined && typeof data.content !== 'string') {
    return 'Field "content" must be a string';
  }
  if (requiresText && (typeof data.content !== 'string' || data.content.trim() === '')) {
    return 'Field "content" is required and must be a non-empty string';
  }

  if (data.date !== undefined && (typeof data.date !== 'string' || Number.isNaN(new Date(data.date).getTime()))) {
    return 'Field "date" must be a valid ISO date string';
  }

  if (data.mood !== undefined && typeof data.mood !== 'string') {
    return 'Field "mood" must be a string';
  }

  if (data.photos !== undefined && (!Array.isArray(data.photos) || data.photos.some((photo) => typeof photo !== 'string'))) {
    return 'Field "photos" must be an array of strings';
  }

  if (data.mediaItems !== undefined && (
    !Array.isArray(data.mediaItems) ||
    data.mediaItems.length > 10 ||
    data.mediaItems.some((item) =>
      !item || typeof item !== 'object' || Array.isArray(item) ||
      !['movie', 'book', 'track'].includes(item.type) ||
      typeof item.title !== 'string' || !item.title.trim() ||
      (item.externalId !== undefined && item.externalId !== null && typeof item.externalId !== 'string') ||
      (item.subtitle !== undefined && item.subtitle !== null && typeof item.subtitle !== 'string') ||
      (item.year !== undefined && item.year !== null && typeof item.year !== 'string') ||
      (item.coverUrl !== undefined && item.coverUrl !== null && typeof item.coverUrl !== 'string') ||
      (item.previewUrl !== undefined && item.previewUrl !== null && typeof item.previewUrl !== 'string') ||
      (item.rating !== undefined && item.rating !== null &&
        (!Number.isInteger(item.rating) || item.rating < 1 || item.rating > 5))
    )
  )) {
    return 'Field "mediaItems" must be an array of up to 10 valid media items';
  }

  if (data.isPrivate !== undefined && typeof data.isPrivate !== 'boolean') {
    return 'Field "isPrivate" must be a boolean';
  }

  if (data.tags !== undefined && (!Array.isArray(data.tags) || data.tags.some((tag) => typeof tag !== 'string' || tag.trim() === ''))) {
    return 'Field "tags" must be an array of non-empty strings';
  }

  if (data.location !== undefined && typeof data.location !== 'string') {
    return 'Field "location" must be a string';
  }

  if (data.diaryId !== undefined && data.diaryId !== null &&
      (!Number.isInteger(Number(data.diaryId)) || Number(data.diaryId) < 1)) {
    return 'Field "diaryId" must be a positive integer or null';
  }

  if (data.isBookmarked !== undefined && typeof data.isBookmarked !== 'boolean') {
    return 'Field "isBookmarked" must be a boolean';
  }

  return null;
}

function normalizeEntryData(data) {
  const entryData = { ...data };
  if (entryData.title !== undefined) entryData.title = entryData.title.trim();
  if (entryData.content !== undefined) entryData.content = entryData.content.trim();
  delete entryData.photos;
  delete entryData.tags;
  delete entryData.mediaItems;
  delete entryData.userId;
  return entryData;
}

const include = [
  { association: 'photos' },
  { association: 'tags' },
  { association: 'diary' },
  { association: 'mediaItems' }
];

async function getAllEntries(req, res, next) {
  const { search, tag, mood, isPrivate, sort, date, diaryId, entryId } = req.query;
  const parsedLimit = Number.parseInt(req.query.limit, 10);
  const parsedOffset = Number.parseInt(req.query.offset, 10);
  const limit = Math.min(Math.max(parsedLimit || 5, 1), 50);
  const offset = Math.max(parsedOffset || 0, 0);

  if (isPrivate !== undefined && isPrivate !== '' && isPrivate !== 'true' && isPrivate !== 'false') {
    return res.status(400).json({ error: 'Query parameter "isPrivate" must be true or false' });
  }
  if (date && !isValidDateOnly(date)) {
    return res.status(400).json({ error: 'Invalid date format; expected YYYY-MM-DD' });
  }
  if (req.query.bookmarked !== undefined && req.query.bookmarked !== 'true' && req.query.bookmarked !== 'false') {
    return res.status(400).json({ error: 'Query parameter "bookmarked" must be true or false' });
  }
  if (req.query.hasPhotos !== undefined && req.query.hasPhotos !== 'true' && req.query.hasPhotos !== 'false') {
    return res.status(400).json({ error: 'Query parameter "hasPhotos" must be true or false' });
  }

  const where = { userId: req.user.id };
  if (entryId !== undefined) {
    const parsedEntryId = parseId(entryId);
    if (parsedEntryId === null) {
      return res.status(400).json({ error: 'Query parameter "entryId" must be a positive integer' });
    }
    where.id = parsedEntryId;
  }
  if (diaryId !== undefined) {
    if (diaryId === 'none') where.diaryId = null;
    else {
      const parsedDiaryId = Number(diaryId);
      if (!Number.isInteger(parsedDiaryId) || parsedDiaryId < 1) {
        return res.status(400).json({ error: 'Query parameter "diaryId" must be a positive integer or none' });
      }
      where.diaryId = parsedDiaryId;
    }
  }
  if (req.query.bookmarked !== undefined) where.isBookmarked = req.query.bookmarked === 'true';
  const photoFilter = req.query.hasPhotos === 'true'
    ? { association: 'photos', required: true }
    : include[0];
  if (req.query.hasPhotos === 'false') {
    where[Op.and] = [...(where[Op.and] || []), { '$photos.id$': null }];
  }
  if (isPrivate !== undefined && isPrivate !== '') where.isPrivate = isPrivate === 'true';
  if (mood) where.mood = mood;
  if (date) where.date = date;
  if (search) {
    const escapedSearch = search.replace(/[\\%_]/g, '\\$&');
    where[Op.or] = [
      { title: { [Op.iLike]: `%${escapedSearch}%` } },
      { content: { [Op.iLike]: `%${escapedSearch}%` } },
      { location: { [Op.iLike]: `%${escapedSearch}%` } },
    ];
  }

  try {
    if (tag) {
      const taggedEntries = await Entry.findAll({
        attributes: ['id'],
        include: [{ model: Tag, as: 'tags', where: { name: tag }, required: true }],
        where: { userId: req.user.id },
        raw: true,
      });
      where[Op.and] = [...(where[Op.and] || []), { id: { [Op.in]: taggedEntries.map((entry) => entry.id) } }];
    }

    const order = sort === 'date-asc'
      ? [['date', 'ASC'], ['id', 'ASC']]
      : sort === 'title'
        ? [['title', 'ASC'], ['id', 'ASC']]
        : [['date', 'DESC'], ['id', 'DESC']];
    const result = await Entry.findAndCountAll({
      where,
      include: [photoFilter, ...include.slice(1)],
      distinct: true,
      order,
      limit,
      offset,
    });
    const total = Array.isArray(result.count) ? result.count.length : result.count;
    res.setHeader('X-Total-Count', total);
    return res.json(result.rows);
  } catch (error) {
    return next(error);
  }
}

async function getEntryById(req, res, next) {
  const id = parseId(req.params.id);
  let entry = null;
  try {
    entry = id === null ? null : await Entry.findOne({ where: { id, userId: req.user.id }, include });
  } catch (error) {
    return next(error);
  }

  if (!entry || entry.userId !== req.user.id) {
    return res.status(404).json({ error: 'Entry not found' });
  }
  return res.json(entry);
}

async function createEntry(req, res, next) {
  const validationError = validateEntryData(req.body);

  if (validationError) {
    return res.status(400).json({ error: validationError });
  }
  if (req.body.date !== undefined && !isEntryDateAllowed(req.body.date)) {
    const { min, max } = getEntryDateBounds();
    return res.status(400).json({ error: `Entry date must be between ${min} and ${max}; future dates are not allowed` });
  }

  try {
    if (req.body.diaryId !== undefined && req.body.diaryId !== null) {
      const diary = await Diary.findOne({ where: { id: req.body.diaryId, userId: req.user.id, isArchived: false } });
      if (!diary) return res.status(400).json({ error: 'Diary not found or archived' });
    }
    const entry = await Entry.create({
      ...normalizeEntryData(req.body),
      date: req.body.date ?? getEntryDateBounds().max,
      userId: req.user.id
    });
    await updateRelations(entry, req.body);
    const savedEntry = await Entry.findByPk(entry.id, { include });
    emitEntryEvent(req, 'entry:created', savedEntry.id);
    await logActivity({
      userId: req.user.id,
      action: 'created',
      entryId: savedEntry.id,
      meta: { title: getEntryDisplayTitle(savedEntry) }
    });
    return res.status(201).json(savedEntry);
  } catch (error) { return next(error); }
}

async function replaceEntry(req, res, next) {
  const id = parseId(req.params.id);
  const validationError = validateEntryData(req.body);

  if (validationError) {
    return res.status(400).json({ error: validationError });
  }

  try {
    const existingEntry = id === null ? null : await Entry.findOne({ where: { id, userId: req.user.id }, include: [{ association: 'photos' }] });
    if (!existingEntry || existingEntry.userId !== req.user.id) {
      return res.status(404).json({ error: 'Entry not found' });
    }
    if (req.body.date !== undefined && req.body.date !== existingEntry.date && !isEntryDateAllowed(req.body.date)) {
      const { min, max } = getEntryDateBounds();
      return res.status(400).json({ error: `Entry date must be between ${min} and ${max}; future dates are not allowed` });
    }
    if (req.body.diaryId !== undefined && req.body.diaryId !== null) {
      const diary = await Diary.findOne({ where: { id: req.body.diaryId, userId: req.user.id } });
      if (!diary || (diary.isArchived && existingEntry.diaryId !== diary.id)) {
        return res.status(400).json({ error: 'Diary not found or archived' });
      }
    }
    await EntryRevision.create({
      entryId: existingEntry.id,
      title: existingEntry.title,
      content: existingEntry.content,
      mood: existingEntry.mood
    });
    await Entry.update(normalizeEntryData(req.body), { where: { id, userId: req.user.id } });
    const entry = await Entry.findByPk(id);
    await updateRelations(entry, req.body);
    if (req.body.photos !== undefined) {
      const retainedPhotos = new Set(req.body.photos);
      await removeUploadedFiles(existingEntry.photos.map((photo) => photo.url).filter((url) => !retainedPhotos.has(url)));
    }
    const savedEntry = await Entry.findByPk(id, { include });
    emitEntryEvent(req, 'entry:updated', savedEntry.id);
    await logActivity({
      userId: req.user.id,
      action: 'updated',
      entryId: savedEntry.id,
      meta: { title: getEntryDisplayTitle(savedEntry) }
    });
    return res.json(savedEntry);
  } catch (error) { return next(error); }
}

async function removeEntry(req, res, next) {
  const id = parseId(req.params.id);

  try {
    const entry = id === null ? null : await Entry.findOne({
      where: { id, userId: req.user.id },
      include: [{ association: 'photos' }, { association: 'mediaItems' }]
    });
    if (!entry || entry.userId !== req.user.id) {
      return res.status(404).json({ error: 'Entry not found' });
    }
    await Entry.destroy({ where: { id, userId: req.user.id } });
    emitEntryEvent(req, 'entry:deleted', id);
    await logActivity({
      userId: req.user.id,
      action: 'deleted',
      entryId: id,
      meta: { title: getEntryDisplayTitle(entry) }
    });
    return res.status(200).json({ message: 'Entry deleted successfully' });
  } catch (error) { return next(error); }
}

async function getStats(req, res, next) {
  const today = req.query.date || getEntryDateBounds().max;
  if (!isValidDateOnly(today)) {
    return res.status(400).json({ error: 'Query parameter "date" must be a valid YYYY-MM-DD date' });
  }
  const month = req.query.month || today.slice(0, 7);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    return res.status(400).json({ error: 'Query parameter "month" must be a valid YYYY-MM value' });
  }

  try {
    const [entries, todayCount, bookmarkedCount, withPhotosCount, questionAnswersCount] = await Promise.all([
      Entry.findAll({
        where: { userId: req.user.id },
        attributes: ['content', 'mood', 'isPrivate'],
        raw: true,
      }),
      Entry.count({ where: { userId: req.user.id, date: today } }),
      Entry.count({ where: { userId: req.user.id, isBookmarked: true } }),
      Entry.count({
        where: { userId: req.user.id },
        include: [{ association: 'photos', required: true }],
        distinct: true
      }),
      Entry.count({
        where: { userId: req.user.id },
        include: [{ association: 'tags', where: { name: 'вопрос-дня' }, required: true }],
        distinct: true
      }),
    ]);
    const byMood = {};
    let words = 0;
    let privateCount = 0;
    for (const entry of entries) {
      if (entry.mood) byMood[entry.mood] = (byMood[entry.mood] || 0) + 1;
      if (entry.isPrivate) privateCount += 1;
      const content = typeof entry.content === 'string' ? entry.content : '';
      if (content.trim()) words += content.split(/\s+/).filter(Boolean).length;
    }

    const startDate = `${month}-01`;
    const endDate = new Date(`${startDate}T00:00:00.000Z`);
    endDate.setUTCMonth(endDate.getUTCMonth() + 1);
    endDate.setUTCDate(endDate.getUTCDate() - 1);
    const calendar = await Entry.findAll({
      attributes: ['date', [fn('COUNT', col('id')), 'count']],
      where: {
        userId: req.user.id,
        date: { [Op.between]: [startDate, endDate.toISOString().slice(0, 10)] }
      },
      group: ['date'],
      order: [['date', 'ASC']],
      raw: true,
    });
    const publicCount = entries.length - privateCount;
    return res.json({
      total: entries.length,
      today: todayCount,
      bookmarked: bookmarkedCount,
      withPhotos: withPhotosCount,
      questionAnswers: questionAnswersCount,
      private: privateCount,
      public: publicCount,
      privateCount,
      publicCount,
      byMood,
      words,
      wordCount: words,
      calendar: calendar.map((item) => ({ date: item.date, count: Number(item.count) })),
      currentStreak: 0,
      longestStreak: 0,
    });
  } catch (error) {
    return next(error);
  }
}

async function getRandomEntry(req, res, next) {
  const excludeId = req.query.exclude === undefined ? null : parseId(req.query.exclude);
  if (req.query.exclude !== undefined && excludeId === null) {
    return res.status(400).json({ error: 'Query parameter "exclude" must be a positive integer' });
  }

  try {
    const where = { userId: req.user.id };
    if (excludeId !== null) where.id = { [Op.ne]: excludeId };
    const entries = await Entry.findAll({ attributes: ['id'], where, raw: true });
    if (entries.length === 0) return res.status(404).json({ error: 'Entry not found' });

    const selected = entries[Math.floor(Math.random() * entries.length)];
    const entry = await Entry.findOne({ where: { id: selected.id, userId: req.user.id }, include });
    return res.json(entry);
  } catch (error) {
    return next(error);
  }
}

async function getTrash(req, res, next) {
  try {
    const entries = await Entry.findAll({
      where: { userId: req.user.id, deletedAt: { [Op.ne]: null } },
      paranoid: false,
      include,
      order: [['deletedAt', 'DESC']]
    });
    return res.json(entries);
  } catch (error) {
    return next(error);
  }
}

async function restoreEntry(req, res, next) {
  const id = parseId(req.params.id);
  try {
    const entry = id === null ? null : await Entry.findOne({
      where: { id, userId: req.user.id },
      paranoid: false
    });
    if (!entry || !entry.deletedAt) return res.status(404).json({ error: 'Deleted entry not found' });
    await entry.restore();
    const restored = await Entry.findByPk(id, { include });
    emitEntryEvent(req, 'entry:restored', id);
    await logActivity({
      userId: req.user.id,
      action: 'restored',
      entryId: id,
      meta: { title: getEntryDisplayTitle(restored) }
    });
    return res.json(restored);
  } catch (error) {
    return next(error);
  }
}

async function forceDeleteEntry(req, res, next) {
  const id = parseId(req.params.id);
  try {
    const entry = id === null ? null : await Entry.findOne({
      where: { id, userId: req.user.id },
      paranoid: false,
      include: [{ association: 'photos' }, { association: 'mediaItems' }]
    });
    if (!entry) return res.status(404).json({ error: 'Entry not found' });
    const photoUrls = entry.photos.map((photo) => photo.url);
    await entry.destroy({ force: true });
    await removeUploadedFiles(photoUrls);
    emitEntryEvent(req, 'entry:deleted', id);
    await logActivity({
      userId: req.user.id,
      action: 'deleted',
      entryId: id,
      meta: { title: getEntryDisplayTitle(entry), permanent: true }
    });
    return res.status(200).json({ message: 'Entry permanently deleted' });
  } catch (error) {
    return next(error);
  }
}

async function getRevisions(req, res, next) {
  const id = parseId(req.params.id);
  try {
    const entry = id === null ? null : await Entry.findOne({ where: { id, userId: req.user.id } });
    if (!entry) return res.status(404).json({ error: 'Entry not found' });
    const revisions = await EntryRevision.findAll({
      where: { entryId: id },
      order: [['createdAt', 'DESC']]
    });
    return res.json(revisions);
  } catch (error) {
    return next(error);
  }
}

async function restoreRevision(req, res, next) {
  const id = parseId(req.params.id);
  const revisionId = parseId(req.params.revisionId);
  try {
    const entry = id === null ? null : await Entry.findOne({ where: { id, userId: req.user.id } });
    const revision = !entry || revisionId === null
      ? null
      : await EntryRevision.findOne({ where: { id: revisionId, entryId: id } });
    if (!entry || !revision) return res.status(404).json({ error: 'Entry revision not found' });
    await EntryRevision.create({
      entryId: entry.id,
      title: entry.title,
      content: entry.content,
      mood: entry.mood
    });
    await entry.update({
      title: revision.title,
      content: revision.content,
      mood: revision.mood
    });
    const updated = await Entry.findByPk(id, { include });
    emitEntryEvent(req, 'entry:updated', id);
    await logActivity({
      userId: req.user.id,
      action: 'updated',
      entryId: id,
      meta: { title: getEntryDisplayTitle(updated), restoredRevisionId: revision.id }
    });
    return res.json(updated);
  } catch (error) {
    return next(error);
  }
}

async function toggleBookmark(req, res, next) {
  const id = parseId(req.params.id);
  try {
    const entry = id === null ? null : await Entry.findOne({ where: { id, userId: req.user.id } });
    if (!entry) return res.status(404).json({ error: 'Entry not found' });
    await entry.update({ isBookmarked: !entry.isBookmarked });
    const updated = await Entry.findByPk(id, { include });
    emitEntryEvent(req, 'entry:updated', id);
    await logActivity({
      userId: req.user.id,
      action: 'updated',
      entryId: id,
      meta: { isBookmarked: updated.isBookmarked }
    });
    return res.json(updated);
  } catch (error) {
    return next(error);
  }
}

async function getExportEntries(req, res, next) {
  const { from, to, diaryId } = req.query;
  if ((from && !isValidDateOnly(from)) || (to && !isValidDateOnly(to))) {
    return res.status(400).json({ error: 'Date filters must use YYYY-MM-DD format' });
  }
  if (from && to && from > to) {
    return res.status(400).json({ error: 'from date must not be after to date' });
  }
  const where = { userId: req.user.id };
  if (from && to) where.date = { [Op.between]: [from, to] };
  else if (from) where.date = { [Op.gte]: from };
  else if (to) where.date = { [Op.lte]: to };
  if (diaryId) {
    const parsedDiaryId = parseId(diaryId);
    if (parsedDiaryId === null) return res.status(400).json({ error: 'diaryId must be a positive integer' });
    where.diaryId = parsedDiaryId;
  }
  try {
    const entries = await Entry.findAll({ where, include, order: [['date', 'ASC'], ['id', 'ASC']] });
    return res.json(entries);
  } catch (error) {
    return next(error);
  }
}

async function getMindMap(req, res, next) {
  try {
    const entries = await Entry.findAll({
      where: { userId: req.user.id },
      attributes: ['id', 'title', 'content', 'date', 'location', 'diaryId'],
      include: [
        { association: 'diary', attributes: ['id', 'name', 'icon'] },
        { association: 'tags', attributes: ['id', 'name'] },
        { association: 'mediaItems', attributes: ['type', 'title'] }
      ],
      order: [['date', 'DESC']]
    });
    return res.json(entries.map((entry) => ({
      ...entry.toJSON(),
      displayTitle: getMindMapDisplayTitle(entry)
    })));
  } catch (error) {
    return next(error);
  }
}

async function getPeriodDigest(req, res, next) {
  const period = req.query.period || 'week';
  if (period !== 'week' && period !== 'month') {
    return res.status(400).json({ error: 'period must be week or month' });
  }
  try {
    return res.json(await getDigest(req.user.id, period));
  } catch (error) {
    return next(error);
  }
}

async function removeUploadedFiles(urls) {
  await Promise.all(urls.filter((url) => typeof url === 'string' && url.startsWith('/uploads/')).map(async (url) => {
    const filename = path.basename(url);
    if (
      url !== `/uploads/${filename}` ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpe?g|png|webp|gif)$/i.test(filename)
    ) return;
    try {
      if (await Photo.findOne({ where: { url } })) return;
    } catch (error) {
      console.error(`Unable to check references for uploaded file "${filename}":`, error);
      return;
    }
    const filePath = path.join(uploadDirectory, filename);
    try {
      await fs.unlink(filePath);
    } catch (error) {
      if (error.code !== 'ENOENT') console.error(`Unable to remove uploaded file "${filename}":`, error);
    }
  }));
}

async function updateRelations(entry, data) {
  if (data.photos !== undefined) {
    await Photo.destroy({ where: { entryId: entry.id } });
    await Photo.bulkCreate(data.photos.map((url) => ({ url, entryId: entry.id })));
  }
  if (data.tags !== undefined) {
    const tags = await Promise.all(data.tags.map((name) => Tag.findOrCreate({ where: { name: name.trim() } }).then(([tag]) => tag)));
    await entry.setTags(tags);
  }
  if (data.mediaItems !== undefined) {
    await EntryMedia.destroy({ where: { entryId: entry.id } });
    await EntryMedia.bulkCreate(data.mediaItems.map((item) => ({
      entryId: entry.id,
      type: item.type,
      externalId: item.externalId ?? null,
      title: item.title.trim(),
      subtitle: item.subtitle ?? null,
      year: item.year ?? null,
      coverUrl: item.coverUrl ?? null,
      previewUrl: item.previewUrl ?? null,
      rating: item.rating ?? null
    })), { validate: true });
  }
}

module.exports = {
  validateEntryData,
  getEntryDisplayTitle,
  getMindMapDisplayTitle,
  getAllEntries,
  getEntryById,
  createEntry,
  replaceEntry,
  removeEntry,
  getStats,
  getRandomEntry,
  getTrash,
  restoreEntry,
  forceDeleteEntry,
  getRevisions,
  restoreRevision,
  toggleBookmark,
  getExportEntries,
  getMindMap,
  getPeriodDigest,
};
