import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateNewPassword } from './password.js';

test('new passwords require a matching confirmation', () => {
  assert.throws(() => validateNewPassword('password123', 'different123'), /Passwords do not match/);
  assert.throws(() => validateNewPassword('password123', ''), /Passwords do not match/);
  assert.doesNotThrow(() => validateNewPassword('password123', 'password123'));
});

test('confirmation does not bypass the minimum password length', () => {
  assert.throws(() => validateNewPassword('short', 'short'), /at least 8 characters/);
});
