const { Op } = require('sequelize');
const { Entry, EntryMedia } = require('../models');
const { searchMedia } = require('../services/media-search');

const mediaTypes = ['movie', 'book', 'track'];

async function search(req, res, next) {
  const { type, q } = req.query;
  if (!mediaTypes.includes(type)) {
    return res.status(400).json({ error: 'type must be movie, book, or track' });
  }
  if (typeof q !== 'string' || q.trim().length < 2 || q.trim().length > 100) {
    return res.status(400).json({ error: 'q must contain between 2 and 100 characters' });
  }
  try {
    return res.json(await searchMedia(type, q.trim()));
  } catch (error) {
    error.status = 502;
    return next(error);
  }
}

async function library(req, res, next) {
  const { type } = req.query;
  if (type && !mediaTypes.includes(type)) {
    return res.status(400).json({ error: 'type must be movie, book, or track' });
  }
  try {
    const entries = await EntryMedia.findAll({
      where: type ? { type } : {},
      include: [{
        model: Entry,
        as: 'entry',
        attributes: ['id', 'title', 'date'],
        where: { userId: req.user.id, deletedAt: { [Op.is]: null } },
        required: true
      }],
      order: [[{ model: Entry, as: 'entry' }, 'date', 'DESC'], ['createdAt', 'DESC']]
    });
    return res.json(entries);
  } catch (error) {
    return next(error);
  }
}

module.exports = { search, library };
