const assert = require('node:assert/strict');
const test = require('node:test');
const bcrypt = require('bcrypt');
const authController = require('../controllers/auth.controller');
const { User } = require('../models');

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

test('changing profile email verifies the password and saves a normalized address', async (context) => {
  const user = {
    id: 7,
    email: 'old@example.com',
    passwordHash: 'stored-hash',
    async save() {}
  };
  context.mock.method(User, 'findByPk', async () => user);
  context.mock.method(User, 'findOne', async () => null);
  context.mock.method(bcrypt, 'compare', async (password, hash) => password === 'current-password' && hash === 'stored-hash');

  const response = createResponse();
  await authController.updateProfileEmail({
    user: { id: 7 },
    body: { email: ' New@Example.com ', currentPassword: 'current-password' }
  }, response, (error) => { throw error; });

  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body, { email: 'new@example.com' });
  assert.equal(user.email, 'new@example.com');
});

test('changing profile email rejects an incorrect current password', async (context) => {
  const user = {
    id: 7,
    email: 'old@example.com',
    passwordHash: 'stored-hash',
    async save() {
      assert.fail('User should not be saved for an incorrect password');
    }
  };
  context.mock.method(User, 'findByPk', async () => user);
  context.mock.method(bcrypt, 'compare', async () => false);

  const response = createResponse();
  await authController.updateProfileEmail({
    user: { id: 7 },
    body: { email: 'new@example.com', currentPassword: 'wrong-password' }
  }, response, (error) => { throw error; });

  assert.equal(response.statusCode, 403);
  assert.equal(response.body.error, 'Current password is incorrect');
  assert.equal(user.email, 'old@example.com');
});

test('changing profile email rejects addresses already owned by another user', async (context) => {
  const user = {
    id: 7,
    email: 'old@example.com',
    passwordHash: 'stored-hash',
    async save() {
      assert.fail('User should not be saved when the email is already in use');
    }
  };
  context.mock.method(User, 'findByPk', async () => user);
  context.mock.method(User, 'findOne', async () => ({ id: 8 }));
  context.mock.method(bcrypt, 'compare', async () => true);

  const response = createResponse();
  await authController.updateProfileEmail({
    user: { id: 7 },
    body: { email: 'used@example.com', currentPassword: 'current-password' }
  }, response, (error) => { throw error; });

  assert.equal(response.statusCode, 409);
  assert.equal(response.body.error, 'Email is already registered');
  assert.equal(user.email, 'old@example.com');
});
