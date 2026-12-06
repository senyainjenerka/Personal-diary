const { DataTypes } = require('sequelize');

module.exports = (sequelize) => sequelize.define('EntryMedia', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  entryId: { type: DataTypes.INTEGER, allowNull: false },
  type: {
    type: DataTypes.STRING,
    allowNull: false,
    validate: { isIn: [['movie', 'book', 'track']] }
  },
  externalId: { type: DataTypes.STRING, allowNull: true },
  title: { type: DataTypes.STRING, allowNull: false, validate: { notEmpty: true } },
  subtitle: { type: DataTypes.STRING, allowNull: true },
  year: { type: DataTypes.STRING, allowNull: true },
  coverUrl: { type: DataTypes.TEXT, allowNull: true },
  previewUrl: { type: DataTypes.TEXT, allowNull: true },
  rating: {
    type: DataTypes.INTEGER,
    allowNull: true,
    validate: { min: 1, max: 5 }
  }
}, { tableName: 'EntryMedia' });
