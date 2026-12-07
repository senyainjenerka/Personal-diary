const { DataTypes } = require('sequelize');

module.exports = (sequelize) => sequelize.define('User', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  email: { type: DataTypes.STRING, allowNull: false, unique: true, validate: { isEmail: true } },
  passwordHash: { type: DataTypes.STRING, allowNull: false },
  isEmailVerified: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  emailVerificationCode: { type: DataTypes.STRING, allowNull: true },
  emailVerificationExpiresAt: { type: DataTypes.DATE, allowNull: true },
  pendingEmail: { type: DataTypes.STRING, allowNull: true },
  failedLoginAttempts: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
  lockUntil: { type: DataTypes.DATE, allowNull: true },
  telegramChatId: { type: DataTypes.STRING, allowNull: true, unique: true },
  telegramLinkCode: { type: DataTypes.STRING(32), allowNull: true, unique: true },
  telegramLinkExpiresAt: { type: DataTypes.DATE, allowNull: true }
}, { tableName: 'Users' });