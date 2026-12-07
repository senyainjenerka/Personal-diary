const assert = require('node:assert/strict');
const test = require('node:test');
const bcrypt = require('bcrypt');
const authController = require('../controllers/auth.controller');
const { User } = require('../models');
const mailer = require('../services/mailer');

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
    }
  };
}

async function call(handler, request) {
  const response = createResponse();
  await handler(request, response, (error) => { throw error; });
  return response;
}

function makeUser(overrides = {}) {
  return {
    id: 7,
    email: 'old@example.com',
    passwordHash: 'stored-hash',
    isEmailVerified: true,
    pendingEmail: null,
    emailVerificationCode: null,
    emailVerificationExpiresAt: null,
    async save() {},
    ...overrides
  };
}

test('changing profile email sends a code without replacing the old address', async (context) => {
  const user = makeUser();
  let sentMessage;
  context.mock.method(User, 'findByPk', async () => user);
  context.mock.method(User, 'findOne', async () => null);
  context.mock.method(bcrypt, 'compare', async (password, hash) => password === 'current-password' && hash === 'stored-hash');
  context.mock.method(mailer, 'sendVerificationEmail', async (email, code) => {
    sentMessage = { email, code };
  });

  const response = await call(authController.updateProfileEmail, {
    user: { id: 7 },
    body: { email: ' New@Example.com ', currentPassword: 'current-password' }
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.body.email, 'new@example.com');
  assert.equal(user.email, 'old@example.com');
  assert.equal(user.pendingEmail, 'new@example.com');
  assert.match(user.emailVerificationCode, /^\d{6}$/);
  assert.equal(sentMessage.email, 'new@example.com');
  assert.equal(sentMessage.code, user.emailVerificationCode);
});

test('changing profile email rejects an incorrect current password', async (context) => {
  const user = makeUser({
    async save() {
      assert.fail('User should not be saved for an incorrect password');
    }
  });
  context.mock.method(User, 'findByPk', async () => user);
  context.mock.method(bcrypt, 'compare', async () => false);

  const response = await call(authController.updateProfileEmail, {
    user: { id: 7 },
    body: { email: 'new@example.com', currentPassword: 'wrong-password' }
  });

  assert.equal(response.statusCode, 403);
  assert.equal(response.body.error, 'Current password is incorrect');
  assert.equal(user.email, 'old@example.com');
});

test('changing profile email rejects addresses already owned by another user', async (context) => {
  const user = makeUser({
    async save() {
      assert.fail('User should not be saved when the email is already in use');
    }
  });
  context.mock.method(User, 'findByPk', async () => user);
  context.mock.method(User, 'findOne', async () => ({ id: 8 }));
  context.mock.method(bcrypt, 'compare', async () => true);

  const response = await call(authController.updateProfileEmail, {
    user: { id: 7 },
    body: { email: 'used@example.com', currentPassword: 'current-password' }
  });

  assert.equal(response.statusCode, 409);
  assert.equal(response.body.error, 'Email is already registered');
  assert.equal(user.email, 'old@example.com');
});

test('confirming a profile email replaces the old address and clears the code', async (context) => {
  const user = makeUser({
    pendingEmail: 'new@example.com',
    emailVerificationCode: '234567',
    emailVerificationExpiresAt: new Date(Date.now() + 60_000)
  });
  context.mock.method(User, 'findByPk', async () => user);

  const response = await call(authController.verifyProfileEmail, {
    user: { id: 7 },
    body: { code: '234567' }
  });

  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body, { email: 'new@example.com' });
  assert.equal(user.email, 'new@example.com');
  assert.equal(user.pendingEmail, null);
  assert.equal(user.emailVerificationCode, null);
  assert.equal(user.emailVerificationExpiresAt, null);
});

test('confirming a profile email rejects an expired code', async (context) => {
  const user = makeUser({
    pendingEmail: 'new@example.com',
    emailVerificationCode: '234567',
    emailVerificationExpiresAt: new Date(Date.now() - 1)
  });
  context.mock.method(User, 'findByPk', async () => user);

  const response = await call(authController.verifyProfileEmail, {
    user: { id: 7 },
    body: { code: '234567' }
  });

  assert.equal(response.statusCode, 400);
  assert.equal(response.body.code, 'VERIFICATION_CODE_EXPIRED');
  assert.equal(user.email, 'old@example.com');
});

test('confirming a profile email rejects an incorrect code', async (context) => {
  const user = makeUser({
    pendingEmail: 'new@example.com',
    emailVerificationCode: '234567',
    emailVerificationExpiresAt: new Date(Date.now() + 60_000)
  });
  context.mock.method(User, 'findByPk', async () => user);

  const response = await call(authController.verifyProfileEmail, {
    user: { id: 7 },
    body: { code: '999999' }
  });

  assert.equal(response.statusCode, 400);
  assert.equal(response.body.code, 'INVALID_VERIFICATION_CODE');
  assert.equal(user.email, 'old@example.com');
});

test('resending a profile email code observes the sixty-second limit', async (context) => {
  const user = makeUser({
    pendingEmail: 'new@example.com',
    emailVerificationCode: '234567',
    emailVerificationExpiresAt: new Date(Date.now() + 14 * 60 * 1000 + 30_000)
  });
  context.mock.method(User, 'findByPk', async () => user);
  context.mock.method(mailer, 'sendVerificationEmail', async () => {
    assert.fail('A code must not be sent during the cooldown');
  });

  const response = await call(authController.resendProfileEmailCode, {
    user: { id: 7 },
    body: {}
  });

  assert.equal(response.statusCode, 429);
  assert.equal(response.body.code, 'VERIFICATION_CODE_RATE_LIMITED');
});

test('resending a profile email code sends to the pending address', async (context) => {
  const user = makeUser({
    pendingEmail: 'new@example.com',
    emailVerificationCode: '234567',
    emailVerificationExpiresAt: new Date(Date.now() - 1)
  });
  let sentMessage;
  context.mock.method(User, 'findByPk', async () => user);
  context.mock.method(mailer, 'sendVerificationEmail', async (email, code) => {
    sentMessage = { email, code };
  });

  const response = await call(authController.resendProfileEmailCode, {
    user: { id: 7 },
    body: {}
  });

  assert.equal(response.statusCode, 200);
  assert.equal(sentMessage.email, 'new@example.com');
  assert.equal(sentMessage.code, user.emailVerificationCode);
});
