const ActivityLog = require('../models/activity-log.model');
const { isMongoConnected } = require('../config/mongo');

async function list(req, res, next) {
  if (!isMongoConnected()) {
    return res.status(503).json({ error: 'История активности временно недоступна: MongoDB не подключена.' });
  }
  const parsedLimit = Number.parseInt(req.query.limit, 10);
  const limit = Math.min(Math.max(parsedLimit || 50, 1), 100);
  try {
    const records = await ActivityLog.find({ userId: req.user.id })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();
    return res.json(records);
  } catch (error) {
    if (!isMongoConnected()) {
      return res.status(503).json({ error: 'История активности временно недоступна: MongoDB не подключена.' });
    }
    return next(error);
  }
}

module.exports = { list };
