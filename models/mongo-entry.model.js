const mongoose = require('mongoose');

const photoSchema = new mongoose.Schema({
  url: { type: String, required: true, trim: true },
  caption: { type: String, trim: true, default: '' },
}, { _id: false });

const commentSchema = new mongoose.Schema({
  author: { type: String, required: true, trim: true },
  content: { type: String, required: true, trim: true, maxlength: 2000 },
  createdAt: { type: Date, default: Date.now },
});

const mongoEntrySchema = new mongoose.Schema({
  userId: { type: String, required: true },
  title: { type: String, required: true, trim: true, maxlength: 200 },
  content: { type: String, required: true, trim: true },
  date: { type: Date, default: Date.now },
  mood: { type: String, trim: true, default: '' },
  location: { type: String, trim: true, default: '' },
  isPrivate: { type: Boolean, default: true },
  tags: { type: [{ type: String, trim: true }], default: [] },
  photos: { type: [photoSchema], default: [] },
  comments: { type: [commentSchema], default: [] },
}, {
  timestamps: true,
  strict: 'throw',
});

mongoEntrySchema.index({ userId: 1, date: -1 });
mongoEntrySchema.index({ userId: 1, tags: 1 });

mongoEntrySchema.methods.addComment = function addComment(author, content) {
  this.comments.push({ author, content });
  return this.save();
};

mongoEntrySchema.statics.findByOwner = function findByOwner(userId, filter = {}) {
  return this.find({ userId, ...filter });
};

module.exports = mongoose.models.MongoEntry
  || mongoose.model('MongoEntry', mongoEntrySchema, 'mongo_entries');
