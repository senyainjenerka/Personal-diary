const { DataTypes } = require('sequelize');

module.exports = (sequelize) => sequelize.define('EntryRevision', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  entryId: { type: DataTypes.INTEGER, allowNull: false },
  title: { type: DataTypes.STRING, allowNull: false },
  content: { type: DataTypes.TEXT, allowNull: false },
  mood: { type: DataTypes.STRING, allowNull: true },
  createdAt: { type: DataTypes.DATE, allowNull: false, defaultValue: DataTypes.NOW }
}, { tableName: 'EntryRevisions', updatedAt: false });
