const mongoose = require('mongoose');

const activityLogSchema = new mongoose.Schema({
  userId: { type: Number, required: true, index: true },
  action: {
    type: String,
    required: true,
    enum: ['created', 'updated', 'deleted', 'restored', 'telegram_reply']
  },
  entryId: { type: Number, default: null },
  meta: { type: mongoose.Schema.Types.Mixed, default: {} },
  createdAt: { type: Date, default: Date.now }
}, { versionKey: false });

activityLogSchema.index({ userId: 1, createdAt: -1 });

module.exports = mongoose.models.ActivityLog || mongoose.model('ActivityLog', activityLogSchema);
