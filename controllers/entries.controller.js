const fs = require('node:fs/promises');
const path = require('node:path');
const { Op, fn, col } = require('sequelize');
const { Entry, Photo, Tag } = require('../models');
const emitEntryEvent = require('../realtime/entry-events');

const uploadDirectory = path.join(__dirname, '..', 'uploads');

function parseId(id) {
  const parsedId = Number(id);
  return Number.isInteger(parsedId) && parsedId > 0 ? parsedId : null;
}

function validateEntryData(data, partial = false) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return 'Request body must be a JSON object';
  }

  if (!partial && (typeof data.title !== 'string' || data.title.trim() === '')) {
    return 'Field "title" is required and must be a non-empty string';
  }

  if (!partial && (typeof data.content !== 'string' || data.content.trim() === '')) {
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

  if (data.isPrivate !== undefined && typeof data.isPrivate !== 'boolean') {
    return 'Field "isPrivate" must be a boolean';
  }

  if (data.tags !== undefined && (!Array.isArray(data.tags) || data.tags.some((tag) => typeof tag !== 'string' || tag.trim() === ''))) {
    return 'Field "tags" must be an array of non-empty strings';
  }

  if (data.location !== undefined && typeof data.location !== 'string') {
    return 'Field "location" must be a string';
  }

  return null;
}

function normalizeEntryData(data) {
  const entryData = { ...data };
  if (entryData.title !== undefined) entryData.title = entryData.title.trim();
  if (entryData.content !== undefined) entryData.content = entryData.content.trim();
  delete entryData.photos;
  delete entryData.tags;
  delete entryData.userId;
  return entryData;
}

const include = [{ association: 'photos' }, { association: 'tags' }];

async function getAllEntries(req, res, next) {
  const { search, tag, mood, isPrivate, sort, date } = req.query;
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

  const where = { userId: req.user.id };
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
      where.id = { [Op.in]: taggedEntries.map((entry) => entry.id) };
    }

    const order = sort === 'date-asc'
      ? [['date', 'ASC'], ['id', 'ASC']]
      : sort === 'title'
        ? [['title', 'ASC'], ['id', 'ASC']]
        : [['date', 'DESC'], ['id', 'DESC']];
    const result = await Entry.findAndCountAll({
      where,
      include,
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

  if (!entry) {
    return res.status(404).json({ error: 'Entry not found' });
  }
  return res.json(entry);
}

async function createEntry(req, res, next) {
  const validationError = validateEntryData(req.body);

  if (validationError) {
    return res.status(400).json({ error: validationError });
  }

  try {
    const entry = await Entry.create({ ...normalizeEntryData(req.body), userId: req.user.id });
    await updateRelations(entry, req.body);
    const savedEntry = await Entry.findByPk(entry.id, { include });
    emitEntryEvent(req, 'entry:created', savedEntry.id);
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
    await Entry.update(normalizeEntryData(req.body), { where: { id, userId: req.user.id } });
    const entry = await Entry.findByPk(id);
    await updateRelations(entry, req.body);
    if (req.body.photos !== undefined) {
      const retainedPhotos = new Set(req.body.photos);
      await removeUploadedFiles(existingEntry.photos.map((photo) => photo.url).filter((url) => !retainedPhotos.has(url)));
    }
    const savedEntry = await Entry.findByPk(id, { include });
    emitEntryEvent(req, 'entry:updated', savedEntry.id);
    return res.json(savedEntry);
  } catch (error) { return next(error); }
}

async function removeEntry(req, res, next) {
  const id = parseId(req.params.id);

  try {
    const entry = id === null ? null : await Entry.findOne({ where: { id, userId: req.user.id }, include: [{ association: 'photos' }] });
    if (!entry || entry.userId !== req.user.id) {
      return res.status(404).json({ error: 'Entry not found' });
    }
    await Entry.destroy({ where: { id, userId: req.user.id } });
    await removeUploadedFiles(entry.photos.map((photo) => photo.url));
    emitEntryEvent(req, 'entry:deleted', id);
    return res.status(200).json({ message: 'Entry deleted successfully' });
  } catch (error) { return next(error); }
}

async function getStats(req, res, next) {
  try {
    const entries = await Entry.findAll({
      where: { userId: req.user.id },
      attributes: ['content', 'mood', 'isPrivate'],
      raw: true,
    });
    const byMood = {};
    let words = 0;
    let privateCount = 0;
    for (const entry of entries) {
      if (entry.mood) byMood[entry.mood] = (byMood[entry.mood] || 0) + 1;
      if (entry.isPrivate) privateCount += 1;
      if (entry.content) words += entry.content.split(/\s+/).filter(Boolean).length;
    }

    const now = new Date();
    const startDate = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
    startDate.setUTCDate(startDate.getUTCDate() - 364);
    const calendar = await Entry.findAll({
      attributes: ['date', [fn('COUNT', col('id')), 'count']],
      where: { userId: req.user.id, date: { [Op.gte]: startDate.toISOString().slice(0, 10) } },
      group: ['date'],
      order: [['date', 'ASC']],
      raw: true,
    });
    const publicCount = entries.length - privateCount;
    return res.json({
      total: entries.length,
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

function isValidDateOnly(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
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
}

module.exports = {
  getAllEntries,
  getEntryById,
  createEntry,
  replaceEntry,
  removeEntry,
  getStats,
  getRandomEntry,
};
