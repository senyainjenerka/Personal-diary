const { Sequelize } = require('sequelize');
const config = require('../config/config')[process.env.NODE_ENV || 'development'];

const sequelize = new Sequelize(process.env[config.use_env_variable], {
  dialect: config.dialect,
  dialectOptions: config.dialectOptions,
  logging: false
});

const Entry = require('./entry.model')(sequelize);
const Photo = require('./photo.model')(sequelize);
const Tag = require('./tag.model')(sequelize);
const EntryTag = require('./entry-tag.model')(sequelize);
const User = require('./user.model')(sequelize);
const Diary = require('./diary.model')(sequelize);
const EntryRevision = require('./entry-revision.model')(sequelize);
const EntryMedia = require('./entry-media.model')(sequelize);

Entry.hasMany(Photo, { foreignKey: 'entryId', as: 'photos', onDelete: 'CASCADE' });
Photo.belongsTo(Entry, { foreignKey: 'entryId' });
Entry.belongsToMany(Tag, { through: EntryTag, as: 'tags', foreignKey: 'entryId' });
Tag.belongsToMany(Entry, { through: EntryTag, as: 'entries', foreignKey: 'tagId' });
User.hasMany(Entry, { foreignKey: 'userId', as: 'entries', onDelete: 'CASCADE' });
Entry.belongsTo(User, { foreignKey: 'userId' });
Diary.hasMany(Entry, { foreignKey: 'diaryId', as: 'entries', onDelete: 'SET NULL' });
Entry.belongsTo(Diary, { foreignKey: 'diaryId', as: 'diary' });
Entry.hasMany(EntryRevision, { foreignKey: 'entryId', as: 'revisions', onDelete: 'CASCADE' });
EntryRevision.belongsTo(Entry, { foreignKey: 'entryId' });
Entry.hasMany(EntryMedia, { foreignKey: 'entryId', as: 'mediaItems', onDelete: 'CASCADE' });
EntryMedia.belongsTo(Entry, { foreignKey: 'entryId', as: 'entry' });
User.hasMany(Diary, { foreignKey: 'userId', as: 'diaries', onDelete: 'CASCADE' });
Diary.belongsTo(User, { foreignKey: 'userId' });

module.exports = { sequelize, Entry, Photo, Tag, EntryTag, User, Diary, EntryRevision, EntryMedia };