const bcrypt = require('bcrypt');
const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const { User } = require('../models');
const ensureDefaultDiaries = require('../services/default-diaries');
const mailer = require('../services/mailer');

const invalidCredentials = 'Invalid email or password';
const verificationCodeLifetime = 15 * 60 * 1000;
const resendCooldown = 60 * 1000;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidEmail(email) {
  return typeof email === 'string' && emailPattern.test(email.trim());
}

function toPublicUser(user) {
  const userData = user.toJSON();
  const {
    passwordHash,
    emailVerificationCode,
    emailVerificationExpiresAt,
    pendingEmail,
    telegramLinkCode,
    telegramLinkExpiresAt,
    ...publicUser
  } = userData;
  return publicUser;
}

function createVerificationCode() {
  return {
    code: String(crypto.randomInt(100000, 1000000)),
    expiresAt: new Date(Date.now() + verificationCodeLifetime)
  };
}

function getResendRetryAfter(user, now = Date.now()) {
  const expiresAt = new Date(user.emailVerificationExpiresAt).getTime();
  const codeSentAt = expiresAt - verificationCodeLifetime;
  if (!Number.isFinite(codeSentAt)) return 0;
  return Math.max(0, Math.ceil((codeSentAt + resendCooldown - now) / 1000));
}

async function updateAndSendVerificationCode(user, email = user.email) {
  const verification = createVerificationCode();
  user.emailVerificationCode = verification.code;
  user.emailVerificationExpiresAt = verification.expiresAt;
  await user.save();
  await mailer.sendVerificationEmail(email, verification.code);
}

async function register(req, res, next) {
  const { email, password } = req.body || {};
  if (!isValidEmail(email)) {
    return res.status(400).json({ error: 'Email must be valid' });
  }
  if (typeof password !== 'string' || password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters' });
  }

  try {
    const normalizedEmail = email.trim().toLowerCase();
    const existingUser = await User.findOne({ where: { email: normalizedEmail } });
    if (existingUser?.isEmailVerified) {
      return res.status(400).json({ error: 'Email is already registered' });
    }

    if (existingUser) {
      const retryAfter = getResendRetryAfter(existingUser);
      if (retryAfter > 0) {
        return res.status(429).json({
          error: 'A verification code was sent recently',
          code: 'VERIFICATION_CODE_RATE_LIMITED',
          retryAfter
        });
      }

      existingUser.passwordHash = await bcrypt.hash(password, 10);
      await updateAndSendVerificationCode(existingUser);
      return res.status(200).json({ message: 'Verification code sent', email: normalizedEmail });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const verification = createVerificationCode();
    const user = await User.create({
      email: normalizedEmail,
      passwordHash,
      isEmailVerified: false,
      emailVerificationCode: verification.code,
      emailVerificationExpiresAt: verification.expiresAt
    });
    await ensureDefaultDiaries(user.id);
    await mailer.sendVerificationEmail(user.email, verification.code);
    return res.status(201).json({ message: 'Verification code sent', email: normalizedEmail });
  } catch (error) {
    return next(error);
  }
}

async function verifyEmail(req, res, next) {
  const { email, code } = req.body || {};
  if (!isValidEmail(email) || typeof code !== 'string' || !/^\d{6}$/.test(code.trim())) {
    return res.status(400).json({ error: 'A valid email and six-digit code are required', code: 'INVALID_VERIFICATION_CODE' });
  }

  try {
    const user = await User.findOne({ where: { email: email.trim().toLowerCase() } });
    if (!user || user.isEmailVerified || user.emailVerificationCode !== code.trim()) {
      return res.status(400).json({ error: 'Verification code is invalid', code: 'INVALID_VERIFICATION_CODE' });
    }

    const expiresAt = new Date(user.emailVerificationExpiresAt).getTime();
    if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
      return res.status(400).json({ error: 'Verification code has expired', code: 'VERIFICATION_CODE_EXPIRED' });
    }

    user.isEmailVerified = true;
    user.emailVerificationCode = null;
    user.emailVerificationExpiresAt = null;
    await user.save();
    await ensureDefaultDiaries(user.id);

    const token = jwt.sign({ id: user.id, email: user.email }, process.env.JWT_SECRET, { expiresIn: '7d' });
    return res.json({ token, user: toPublicUser(user) });
  } catch (error) {
    return next(error);
  }
}

async function resendCode(req, res, next) {
  const { email } = req.body || {};
  if (!isValidEmail(email)) {
    return res.status(400).json({ error: 'Email must be valid' });
  }

  try {
    const normalizedEmail = email.trim().toLowerCase();
    const user = await User.findOne({ where: { email: normalizedEmail } });
    if (!user) return res.status(404).json({ error: 'User not found' });
    if (user.isEmailVerified) {
      return res.status(400).json({ error: 'Email is already verified', code: 'EMAIL_ALREADY_VERIFIED' });
    }

    const retryAfter = getResendRetryAfter(user);
    if (retryAfter > 0) {
      return res.status(429).json({
        error: 'A verification code was sent recently',
        code: 'VERIFICATION_CODE_RATE_LIMITED',
        retryAfter
      });
    }

    await updateAndSendVerificationCode(user);
    return res.json({ message: 'Verification code sent', retryAfter: 60 });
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
        await user.save();
        return res.status(423).json({
          error: `Account is locked. Try again after ${user.lockUntil.toISOString()}`
        });
      }
      await user.save();
      return res.status(401).json({ error: invalidCredentials });
    }

    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    await user.save();
    if (!user.isEmailVerified) {
      return res.status(403).json({
        error: 'Email is not verified',
        code: 'EMAIL_NOT_VERIFIED',
        retryAfter: getResendRetryAfter(user)
      });
    }
    await ensureDefaultDiaries(user.id);
    const token = jwt.sign({ id: user.id, email: user.email }, process.env.JWT_SECRET, { expiresIn: '7d' });
    return res.json({ token });
  } catch (error) {
    return next(error);
  }
}

async function getProfile(req, res, next) {
  try {
    const user = await User.findByPk(req.user.id, {
      attributes: {
        exclude: [
          'passwordHash',
          'telegramLinkCode',
          'telegramLinkExpiresAt',
          'emailVerificationCode'
        ]
      }
    });
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    const profile = user.toJSON();
    profile.emailChangeRetryAfter = user.pendingEmail ? getResendRetryAfter(user) : 0;
    delete profile.emailVerificationExpiresAt;
    return res.json(profile);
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

    const verification = createVerificationCode();
    user.pendingEmail = normalizedEmail;
    user.emailVerificationCode = verification.code;
    user.emailVerificationExpiresAt = verification.expiresAt;
    await user.save();
    await mailer.sendVerificationEmail(user.pendingEmail, verification.code);
    return res.json({ message: 'Verification code sent', email: user.pendingEmail, retryAfter: 60 });
  } catch (error) {
    if (error.name === 'SequelizeUniqueConstraintError') {
      return res.status(409).json({ error: 'Email is already registered' });
    }
    return next(error);
  }
}

async function verifyProfileEmail(req, res, next) {
  const { code } = req.body || {};
  if (typeof code !== 'string' || !/^\d{6}$/.test(code.trim())) {
    return res.status(400).json({ error: 'Verification code is invalid', code: 'INVALID_VERIFICATION_CODE' });
  }

  try {
    const user = await User.findByPk(req.user.id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    if (!user.pendingEmail || user.emailVerificationCode !== code.trim()) {
      return res.status(400).json({ error: 'Verification code is invalid', code: 'INVALID_VERIFICATION_CODE' });
    }

    const expiresAt = new Date(user.emailVerificationExpiresAt).getTime();
    if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
      return res.status(400).json({ error: 'Verification code has expired', code: 'VERIFICATION_CODE_EXPIRED' });
    }

    const email = user.pendingEmail;
    user.email = email;
    user.pendingEmail = null;
    user.emailVerificationCode = null;
    user.emailVerificationExpiresAt = null;
    await user.save();
    return res.json({ email: user.email });
  } catch (error) {
    if (error.name === 'SequelizeUniqueConstraintError') {
      return res.status(409).json({ error: 'Email is already registered' });
    }
    return next(error);
  }
}

async function resendProfileEmailCode(req, res, next) {
  try {
    const user = await User.findByPk(req.user.id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    if (!user.pendingEmail) {
      return res.status(400).json({ error: 'There is no pending email change' });
    }

    const retryAfter = getResendRetryAfter(user);
    if (retryAfter > 0) {
      return res.status(429).json({
        error: 'A verification code was sent recently',
        code: 'VERIFICATION_CODE_RATE_LIMITED',
        retryAfter
      });
    }

    await updateAndSendVerificationCode(user, user.pendingEmail);
    return res.json({ message: 'Verification code sent', retryAfter: 60 });
  } catch (error) {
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

module.exports = {
  register,
  verifyEmail,
  resendCode,
  login,
  getProfile,
  updateProfileEmail,
  verifyProfileEmail,
  resendProfileEmailCode,
  createTelegramLink
};