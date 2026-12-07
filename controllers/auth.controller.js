const bcrypt = require('bcrypt');
const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const { User } = require('../models');
const ensureDefaultDiaries = require('../services/default-diaries');

const invalidCredentials = 'Invalid email or password';

async function register(req, res, next) {
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  try {
    const normalizedEmail = email.trim().toLowerCase();
    if (await User.findOne({ where: { email: normalizedEmail } })) {
      return res.status(400).json({ error: 'Email is already registered' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({ email: normalizedEmail, passwordHash });
    await ensureDefaultDiaries(user.id);
    const { passwordHash: omittedPasswordHash, ...publicUser } = user.toJSON();
    return res.status(201).json(publicUser);
  } catch (error) {
    return next(error);
  }
}

async function login(req, res, next) {
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  try {
    const user = await User.findOne({ where: { email: email.trim().toLowerCase() } });
    if (!user) {
      return res.status(401).json({ error: invalidCredentials });
    }

    
    if (user.lockUntil && user.lockUntil.getTime() > Date.now()) {
      return res.status(423).json({
        error: `Account is locked. Try again after ${user.lockUntil.toISOString()}`
      });
    }

    const passwordMatches = await bcrypt.compare(password, user.passwordHash);
    if (!passwordMatches) {
      user.failedLoginAttempts += 1;
      if (user.failedLoginAttempts >= 5) {
        user.failedLoginAttempts = 0;
        user.lockUntil = new Date(Date.now() + 5 * 60 * 1000);
      }
      await user.save();
      return res.status(401).json({ error: invalidCredentials });
    }

    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    await user.save();
    await ensureDefaultDiaries(user.id);
    const token = jwt.sign({ id: user.id, email: user.email }, process.env.JWT_SECRET, { expiresIn: '1h' });
    return res.json({ token });
  } catch (error) {
    return next(error);
  }
}

async function getProfile(req, res, next) {
  try {
    const user = await User.findByPk(req.user.id, {
      attributes: { exclude: ['passwordHash', 'telegramLinkCode', 'telegramLinkExpiresAt'] }
    });
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    return res.json(user);
  } catch (error) {
    return next(error);
  }
}

async function updateProfileEmail(req, res, next) {
  const { email, currentPassword } = req.body || {};
  if (typeof email !== 'string' || typeof currentPassword !== 'string' || !email.trim() || !currentPassword) {
    return res.status(400).json({ error: 'Email and current password are required' });
  }

  const normalizedEmail = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    return res.status(400).json({ error: 'Email must be valid' });
  }

  try {
    const user = await User.findByPk(req.user.id);
    if (!user) return res.status(404).json({ error: 'User not found' });

    if (!(await bcrypt.compare(currentPassword, user.passwordHash))) {
      return res.status(403).json({ error: 'Current password is incorrect' });
    }

    if (normalizedEmail === user.email.toLowerCase()) {
      return res.status(400).json({ error: 'Email is unchanged' });
    }

    if (await User.findOne({ where: { email: normalizedEmail } })) {
      return res.status(409).json({ error: 'Email is already registered' });
    }

    user.email = normalizedEmail;
    await user.save();
    return res.json({ email: user.email });
  } catch (error) {
    if (error.name === 'SequelizeUniqueConstraintError') {
      return res.status(409).json({ error: 'Email is already registered' });
    }
    return next(error);
  }
}

async function createTelegramLink(req, res, next) {
  if (!process.env.TELEGRAM_BOT_TOKEN) {
    return res.status(503).json({ error: 'Telegram bot is not configured on this server' });
  }
  try {
    const user = await User.findByPk(req.user.id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    user.telegramLinkCode = crypto.randomBytes(16).toString('hex');
    user.telegramLinkExpiresAt = new Date(Date.now() + 10 * 60 * 1000);
    await user.save();
    return res.json({
      code: user.telegramLinkCode,
      expiresAt: user.telegramLinkExpiresAt,
      botUsername: process.env.TELEGRAM_BOT_USERNAME || null
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = { register, login, getProfile, updateProfileEmail, createTelegramLink };