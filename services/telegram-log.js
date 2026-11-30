const TelegramLog = require('../models/telegram-log.model');
const { isMongoConnected } = require('../config/mongo');

async function saveTelegramLog(data) {
  if (!isMongoConnected()) {
    console.warn(`MongoDB is unavailable; skipped Telegram "${data.type}" log.`);
    return false;
  }
  try {
    await TelegramLog.create(data);
    return true;
  } catch (error) {
    console.warn(`Unable to write Telegram log: ${error.message}`);
    return false;
  }
}

async function findTelegramQuestion(userId, messageId) {
  if (!isMongoConnected()) return null;
  try {
    return await TelegramLog.findOne({ userId, type: 'question', messageId }).lean();
  } catch (error) {
    console.warn(`Unable to read Telegram question log: ${error.message}`);
    return null;
  }
}

async function getQuestionHistory(userId) {
  if (!isMongoConnected()) return [];
  try {
    return await TelegramLog.distinct('question', { userId, type: 'question' });
  } catch (error) {
    console.warn(`Unable to read Telegram question history: ${error.message}`);
    return [];
  }
}

async function findQuestionForDate(userId, date) {
  if (!isMongoConnected()) return null;
  try {
    const start = new Date(`${date}T00:00:00.000Z`);
    const end = new Date(start);
    end.setUTCDate(end.getUTCDate() + 1);
    return await TelegramLog.findOne({
      userId,
      type: 'question',
      createdAt: { $gte: start, $lt: end }
    }).sort({ createdAt: -1 }).lean();
  } catch (error) {
    console.warn(`Unable to read today's Telegram question: ${error.message}`);
    return null;
  }
}

async function hasDigestForDate(userId, date) {
  if (!isMongoConnected()) return false;
  try {
    const start = new Date(`${date}T00:00:00.000Z`);
    const end = new Date(start);
    end.setUTCDate(end.getUTCDate() + 1);
    return Boolean(await TelegramLog.exists({
      userId,
      type: 'digest',
      createdAt: { $gte: start, $lt: end }
    }));
  } catch (error) {
    console.warn(`Unable to read Telegram digest history: ${error.message}`);
    return false;
  }
}

module.exports = {
  saveTelegramLog,
  findTelegramQuestion,
  getQuestionHistory,
  findQuestionForDate,
  hasDigestForDate
};
