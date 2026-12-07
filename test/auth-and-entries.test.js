const assert = require('node:assert/strict');
const test = require('node:test');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const authController = require('../controllers/auth.controller');
const entriesController = require('../controllers/entries.controller');
const authMiddleware = require('../middleware/auth.middleware');
const { Diary, Entry, User } = require('../models');
const mailer = require('../services/mailer');

process.env.JWT_SECRET ||= 'auth-and-entries-test-secret';

function createResponse() {
  return {
    statusCode: 200,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
    setHeader() {}
  };
}

async function call(handler, request) {
  const response = createResponse();
  await handler(request, response, (error) => { throw error; });
  return response;
}

function makeUser(overrides = {}) {
  const user = {
    id: 7,
    email: 'diary@example.com',
    passwordHash: 'stored-hash',
    isEmailVerified: false,
    emailVerificationCode: null,
    emailVerificationExpiresAt: null,
    failedLoginAttempts: 0,
    lockUntil: null,
    saveCalls: 0,
    async save() {
      this.saveCalls += 1;
    },
    toJSON() {
      return {
        id: this.id,
        email: this.email,
        passwordHash: this.passwordHash,
        isEmailVerified: this.isEmailVerified,
        emailVerificationCode: this.emailVerificationCode,
        emailVerificationExpiresAt: this.emailVerificationExpiresAt,
        telegramLinkCode: null,
        telegramLinkExpiresAt: null
      };
    },
    ...overrides
  };
  return user;
}

test('register rejects passwords shorter than six characters', async (context) => {
  context.mock.method(User, 'findOne', async () => {
    assert.fail('User lookup should not run for invalid registration data');
  });

  const response = await call(authController.register, {
    body: { email: 'diary@example.com', password: '12345' }
  });

  assert.equal(response.statusCode, 400);
  assert.equal(response.body.error, 'Password must be at least 6 characters');
});

test('register saves an unverified user and sends a six-digit code', async (context) => {
  const user = makeUser();
  const sentMessages = [];
  let createdUserData;

  context.mock.method(User, 'findOne', async () => null);
  context.mock.method(User, 'create', async (data) => {
    createdUserData = data;
    Object.assign(user, data);
    return user;
  });
  context.mock.method(Diary, 'count', async () => 1);
  context.mock.method(bcrypt, 'hash', async () => 'new-hash');
  context.mock.method(mailer, 'sendVerificationEmail', async (email, code) => {
    sentMessages.push({ email, code });
  });

  const response = await call(authController.register, {
    body: { email: ' Diary@Example.com ', password: 'secret6' }
  });

  assert.equal(response.statusCode, 201);
  assert.deepEqual(response.body, { message: 'Verification code sent', email: 'diary@example.com' });
  assert.equal(createdUserData.email, 'diary@example.com');
  assert.equal(createdUserData.isEmailVerified, false);
  assert.match(createdUserData.emailVerificationCode, /^\d{6}$/);
  assert.ok(createdUserData.emailVerificationExpiresAt.getTime() > Date.now());
  assert.deepEqual(sentMessages, [{ email: 'diary@example.com', code: createdUserData.emailVerificationCode }]);
});

test('register resends a fresh code for an existing unverified user', async (context) => {
  const user = makeUser({
    passwordHash: 'old-hash',
    emailVerificationCode: '111111',
    emailVerificationExpiresAt: new Date(Date.now() + 13 * 60 * 1000)
  });
  let sentCode;

  context.mock.method(User, 'findOne', async () => user);
  context.mock.method(User, 'create', async () => assert.fail('A second account must not be created'));
  context.mock.method(bcrypt, 'hash', async (password, rounds) => {
    assert.equal(password, 'another6');
    assert.equal(rounds, 10);
    return 'new-hash';
  });
  context.mock.method(mailer, 'sendVerificationEmail', async (email, code) => {
    assert.equal(email, user.email);
    sentCode = code;
  });

  const response = await call(authController.register, {
    body: { email: user.email, password: 'another6' }
  });

  assert.equal(response.statusCode, 200);
  assert.notEqual(sentCode, '111111');
  assert.equal(user.passwordHash, 'new-hash');
  assert.equal(user.emailVerificationCode, sentCode);
  assert.equal(user.saveCalls, 1);
});

test('register rate limits repeat registration for an unverified email', async (context) => {
  const user = makeUser({
    emailVerificationCode: '111111',
    emailVerificationExpiresAt: new Date(Date.now() + 14 * 60 * 1000 + 30_000)
  });
  context.mock.method(User, 'findOne', async () => user);
  context.mock.method(bcrypt, 'hash', async () => {
    assert.fail('Password should not be hashed during the resend cooldown');
  });
  context.mock.method(mailer, 'sendVerificationEmail', async () => {
    assert.fail('No email should be sent during the resend cooldown');
  });

  const response = await call(authController.register, {
    body: { email: user.email, password: 'another6' }
  });

  assert.equal(response.statusCode, 429);
  assert.equal(response.body.error, 'A verification code was sent recently');
  assert.equal(response.body.code, 'VERIFICATION_CODE_RATE_LIMITED');
  assert.equal(typeof response.body.retryAfter, 'number');
  assert.ok(response.body.retryAfter > 0 && response.body.retryAfter <= 30);
  assert.equal(user.passwordHash, 'stored-hash');
  assert.equal(user.saveCalls, 0);
});

test('verifyEmail confirms the account and returns a seven-day JWT', async (context) => {
  const user = makeUser({
    emailVerificationCode: '234567',
    emailVerificationExpiresAt: new Date(Date.now() + 60_000)
  });
  context.mock.method(User, 'findOne', async () => user);
  context.mock.method(Diary, 'count', async () => 1);

  const response = await call(authController.verifyEmail, {
    body: { email: user.email, code: '234567' }
  });

  assert.equal(response.statusCode, 200);
  assert.equal(user.isEmailVerified, true);
  assert.equal(user.emailVerificationCode, null);
  assert.equal(user.emailVerificationExpiresAt, null);
  assert.equal(response.body.user.isEmailVerified, true);
  assert.equal('passwordHash' in response.body.user, false);
  assert.equal('emailVerificationCode' in response.body.user, false);
  const tokenPayload = jwt.verify(response.body.token, process.env.JWT_SECRET);
  assert.equal(tokenPayload.id, user.id);
  assert.equal(tokenPayload.exp - tokenPayload.iat, 7 * 24 * 60 * 60);
});

test('verifyEmail rejects an incorrect code', async (context) => {
  const user = makeUser({
    emailVerificationCode: '234567',
    emailVerificationExpiresAt: new Date(Date.now() + 60_000)
  });
  context.mock.method(User, 'findOne', async () => user);

  const response = await call(authController.verifyEmail, {
    body: { email: user.email, code: '999999' }
  });

  assert.equal(response.statusCode, 400);
  assert.equal(response.body.code, 'INVALID_VERIFICATION_CODE');
  assert.equal(user.isEmailVerified, false);
});

test('verifyEmail rejects an expired code', async (context) => {
  const user = makeUser({
    emailVerificationCode: '234567',
    emailVerificationExpiresAt: new Date(Date.now() - 1)
  });
  context.mock.method(User, 'findOne', async () => user);

  const response = await call(authController.verifyEmail, {
    body: { email: user.email, code: '234567' }
  });

  assert.equal(response.statusCode, 400);
  assert.equal(response.body.code, 'VERIFICATION_CODE_EXPIRED');
});

test('resendCode enforces the sixty-second limit', async (context) => {
  const user = makeUser({
    emailVerificationCode: '234567',
    emailVerificationExpiresAt: new Date(Date.now() + 14 * 60 * 1000 + 30_000)
  });
  context.mock.method(User, 'findOne', async () => user);
  context.mock.method(mailer, 'sendVerificationEmail', async () => {
    assert.fail('A code must not be sent during the cooldown');
  });

  const response = await call(authController.resendCode, {
    body: { email: user.email }
  });

  assert.equal(response.statusCode, 429);
  assert.equal(response.body.code, 'VERIFICATION_CODE_RATE_LIMITED');
  assert.ok(response.body.retryAfter > 0 && response.body.retryAfter <= 30);
});

test('login rejects an unverified email after checking the password', async (context) => {
  const user = makeUser();
  context.mock.method(User, 'findOne', async () => user);
  context.mock.method(bcrypt, 'compare', async () => true);

  const response = await call(authController.login, {
    body: { email: user.email, password: 'secret6' }
  });

  assert.equal(response.statusCode, 403);
  assert.equal(response.body.code, 'EMAIL_NOT_VERIFIED');
});

test('login locks an account on the fifth wrong password', async (context) => {
  const user = makeUser({ isEmailVerified: true });
  context.mock.method(User, 'findOne', async () => user);
  context.mock.method(bcrypt, 'compare', async () => false);

  let response;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    response = await call(authController.login, {
      body: { email: user.email, password: 'wrong-password' }
    });
  }

  assert.equal(response.statusCode, 423);
  assert.equal(user.failedLoginAttempts, 0);
  assert.ok(user.lockUntil.getTime() > Date.now());
});

test('authMiddleware rejects missing and invalid tokens and accepts a valid token', () => {
  const missingResponse = createResponse();
  authMiddleware({ get: () => undefined }, missingResponse, () => assert.fail('Missing token must be rejected'));
  assert.equal(missingResponse.statusCode, 401);

  const invalidResponse = createResponse();
  authMiddleware({ get: () => 'Bearer not-a-token' }, invalidResponse, () => assert.fail('Invalid token must be rejected'));
  assert.equal(invalidResponse.statusCode, 401);

  const token = jwt.sign({ id: 7, email: 'diary@example.com' }, process.env.JWT_SECRET);
  const request = { get: () => `Bearer ${token}` };
  authMiddleware(request, createResponse(), () => {});
  assert.deepEqual(request.user, { id: 7, email: 'diary@example.com' });
});

test('getEntryById returns 404 for another user entry', async (context) => {
  context.mock.method(Entry, 'findOne', async ({ where }) => {
    assert.deepEqual(where, { id: 12, userId: 7 });
    return { id: 12, userId: 8 };
  });

  const response = await call(entriesController.getEntryById, {
    params: { id: '12' },
    user: { id: 7 }
  });

  assert.equal(response.statusCode, 404);
  assert.deepEqual(response.body, { error: 'Entry not found' });
});

test('removeEntry returns 404 and does not delete another user entry', async (context) => {
  context.mock.method(Entry, 'findOne', async ({ where }) => {
    assert.deepEqual(where, { id: 12, userId: 7 });
    return { id: 12, userId: 8 };
  });
  const destroy = context.mock.method(Entry, 'destroy', async () => {});

  const response = await call(entriesController.removeEntry, {
    params: { id: '12' },
    user: { id: 7 }
  });

  assert.equal(response.statusCode, 404);
  assert.equal(destroy.mock.callCount(), 0);
});
