const { DataTypes } = require('sequelize');

module.exports = (sequelize) => sequelize.define('Entry', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  title: { type: DataTypes.STRING, allowNull: false, defaultValue: '' },
  content: { type: DataTypes.TEXT, allowNull: false, defaultValue: '' },
  date: { type: DataTypes.DATEONLY, allowNull: false, defaultValue: DataTypes.NOW },
  mood: { type: DataTypes.STRING, allowNull: true },
  isPrivate: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  userId: { type: DataTypes.INTEGER, allowNull: true },
  location: { type: DataTypes.STRING, allowNull: true },
  diaryId: { type: DataTypes.INTEGER, allowNull: true },
  isBookmarked: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false }
}, { tableName: 'Entries', paranoid: true });