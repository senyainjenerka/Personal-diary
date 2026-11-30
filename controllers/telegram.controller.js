const { choosePrompt } = require('../services/reflection-question');
const {
  findQuestionForDate,
  getQuestionHistory
} = require('../services/telegram-log');
const { User } = require('../models');

async function getQuestion(req, res, next) {
  try {
    const today = new Date().toISOString().slice(0, 10);
    const existing = await findQuestionForDate(req.user.id, today);
    const question = existing?.question || choosePrompt(
      await getQuestionHistory(req.user.id),
      `${req.user.id}:${today}`
    );
    const user = await User.findByPk(req.user.id, { attributes: ['telegramChatId'] });
    return res.json({
      date: today,
      question,
      telegramConnected: Boolean(user?.telegramChatId),
      botUsername: process.env.TELEGRAM_BOT_USERNAME || null
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = { getQuestion };
