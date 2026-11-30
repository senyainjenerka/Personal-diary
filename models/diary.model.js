const { DataTypes } = require('sequelize');

module.exports = (sequelize) => sequelize.define('Diary', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  userId: { type: DataTypes.INTEGER, allowNull: false },
  name: { type: DataTypes.STRING(80), allowNull: false },
  icon: { type: DataTypes.STRING(16), allowNull: false, defaultValue: '📔' },
  isArchived: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false }
}, { tableName: 'Diaries' });
