const mongoose = require('mongoose');
const MongoEntry = require('../models/mongo-entry.model');

const editableFields = ['title', 'content', 'date', 'mood', 'location', 'isPrivate', 'tags', 'photos'];

function parseId(id) {
  return mongoose.isValidObjectId(id) ? id : null;
}

function pickEditableFields(body) {
  return Object.fromEntries(editableFields
    .filter((field) => Object.hasOwn(body, field))
    .map((field) => [field, normalizeField(field, body[field])]));
}

function normalizeField(field, value) {
  if (field === 'photos' && Array.isArray(value)) {
    return value.map((photo) => (typeof photo === 'string' ? { url: photo } : photo));
  }
  if (field === 'tags' && Array.isArray(value)) {
    return value.map((tag) => (typeof tag === 'string' ? tag.trim() : tag));
  }
  return value;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isValidDate(value) {
  return typeof value === 'string'
    && /^\d{4}-\d{2}-\d{2}$/.test(value)
    && !Number.isNaN(new Date(`${value}T00:00:00.000Z`).getTime())
    && new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value;
}

async function getEntries(req, res, next) {
  for (const key of ['search', 'tag', 'mood', 'isPrivate', 'date', 'sort']) {
    if (req.query[key] !== undefined && typeof req.query[key] !== 'string') {
      return res.status(400).json({ error: `Query parameter "${key}" must be a string` });
    }
  }

  const parsedLimit = Number.parseInt(req.query.limit, 10);
  const parsedOffset = Number.parseInt(req.query.offset, 10);
  const limit = Math.min(Math.max(parsedLimit || 5, 1), 50);
  const offset = Math.max(parsedOffset || 0, 0);
  const filter = {};

  if (req.query.tag) filter.tags = req.query.tag;
  if (req.query.mood) filter.mood = req.query.mood;
  if (req.query.isPrivate !== undefined && req.query.isPrivate !== '') {
    if (req.query.isPrivate !== 'true' && req.query.isPrivate !== 'false') {
      return res.status(400).json({ error: 'Query parameter "isPrivate" must be true or false' });
    }
    filter.isPrivate = req.query.isPrivate === 'true';
  }
  if (req.query.date) {
    if (!isValidDate(req.query.date)) {
      return res.status(400).json({ error: 'Invalid date format; expected YYYY-MM-DD' });
    }
    const start = new Date(`${req.query.date}T00:00:00.000Z`);
    const end = new Date(start);
    end.setUTCDate(end.getUTCDate() + 1);
    filter.date = { $gte: start, $lt: end };
  }
  if (req.query.search) {
    const expression = new RegExp(escapeRegex(req.query.search), 'i');
    filter.$or = [{ title: expression }, { content: expression }, { location: expression }];
  }

  const sort = req.query.sort === 'date-asc'
    ? { date: 1, _id: 1 }
    : req.query.sort === 'title'
      ? { title: 1, _id: 1 }
      : { date: -1, _id: -1 };

  try {
    const [entries, total] = await Promise.all([
      MongoEntry.findByOwner(String(req.user.id), filter).sort(sort).skip(offset).limit(limit).lean(),
      MongoEntry.countDocuments({ userId: String(req.user.id), ...filter }),
    ]);
    res.setHeader('X-Total-Count', total);
    return res.json(entries);
  } catch (error) {
    return next(error);
  }
}

async function getEntry(req, res, next) {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid MongoDB entry id' });

  try {
    const entry = await MongoEntry.findOne({ _id: id, userId: String(req.user.id) });
    if (!entry) return res.status(404).json({ error: 'Entry not found' });
    return res.json(entry);
  } catch (error) {
    return next(error);
  }
}

async function createEntry(req, res, next) {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    return res.status(400).json({ error: 'Request body must be a JSON object' });
  }
  const fields = pickEditableFields(req.body);
  if (typeof fields.title !== 'string' || !fields.title.trim()) {
    return res.status(400).json({ error: 'Field "title" is required' });
  }
  if (typeof fields.content !== 'string' || !fields.content.trim()) {
    return res.status(400).json({ error: 'Field "content" is required' });
  }

  try {
    const entry = await MongoEntry.create({ ...fields, userId: String(req.user.id) });
    return res.status(201).json(entry);
  } catch (error) {
    return next(error);
  }
}

async function updateEntry(req, res, next) {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid MongoDB entry id' });
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    return res.status(400).json({ error: 'Request body must be a JSON object' });
  }
  const fields = pickEditableFields(req.body);
  if (req.method === 'PUT' && (!fields.title || !fields.content)) {
    return res.status(400).json({ error: 'PUT requires both "title" and "content"; use PATCH for partial updates' });
  }

  try {
    const entry = await MongoEntry.findOne({ _id: id, userId: String(req.user.id) });
    if (!entry) return res.status(404).json({ error: 'Entry not found' });
    entry.set(fields);
    await entry.save();
    return res.json(entry);
  } catch (error) {
    return next(error);
  }
}

async function deleteEntry(req, res, next) {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid MongoDB entry id' });

  try {
    const entry = await MongoEntry.findOneAndDelete({ _id: id, userId: String(req.user.id) });
    if (!entry) return res.status(404).json({ error: 'Entry not found' });
    return res.json({ message: 'Entry deleted successfully', entry });
  } catch (error) {
    return next(error);
  }
}

async function addComment(req, res, next) {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid MongoDB entry id' });
  if (typeof req.body?.content !== 'string' || !req.body.content.trim()) {
    return res.status(400).json({ error: 'Comment content is required' });
  }

  try {
    const entry = await MongoEntry.findOne({ _id: id, userId: String(req.user.id) });
    if (!entry) return res.status(404).json({ error: 'Entry not found' });
    await entry.addComment(req.user.email, req.body.content.trim());
    return res.status(201).json(entry.comments[entry.comments.length - 1]);
  } catch (error) {
    return next(error);
  }
}

async function updateComment(req, res, next) {
  const id = parseId(req.params.id);
  const commentId = parseId(req.params.commentId);
  if (!id || !commentId) return res.status(400).json({ error: 'Invalid entry or comment id' });
  if (typeof req.body?.content !== 'string' || !req.body.content.trim()) {
    return res.status(400).json({ error: 'Comment content is required' });
  }

  try {
    const entry = await MongoEntry.findOne({ _id: id, userId: String(req.user.id) });
    if (!entry) return res.status(404).json({ error: 'Entry not found' });
    const comment = entry.comments.id(commentId);
    if (!comment) return res.status(404).json({ error: 'Comment not found' });
    comment.content = req.body.content.trim();
    await entry.save();
    return res.json(comment);
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  getEntries,
  getEntry,
  createEntry,
  updateEntry,
  deleteEntry,
  addComment,
  updateComment,
};
