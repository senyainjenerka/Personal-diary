const ActivityLog = require('../models/activity-log.model');
const { isMongoConnected } = require('../config/mongo');

async function logActivity({ userId, action, entryId = null, meta = {} }) {
  if (!isMongoConnected()) {
    console.warn(`MongoDB is unavailable; skipped activity log "${action}".`);
    return false;
  }

  try {
    await ActivityLog.create({ userId, action, entryId, meta });
    return true;
  } catch (error) {
    console.warn(`Unable to write activity log "${action}": ${error.message}`);
    return false;
  }
}

module.exports = logActivity;
