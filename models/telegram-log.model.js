const mongoose = require('mongoose');

const telegramLogSchema = new mongoose.Schema({
  userId: { type: Number, required: true, index: true },
  type: { type: String, required: true, enum: ['question', 'answer', 'digest'] },
  question: { type: String, default: '' },
  answer: { type: String, default: '' },
  messageId: { type: Number, default: null },
  createdAt: { type: Date, default: Date.now }
}, { versionKey: false });

telegramLogSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.models.TelegramLog || mongoose.model('TelegramLog', telegramLogSchema);
