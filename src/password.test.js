import { describe, expect, it } from 'vitest';
import { validateNewPassword } from './password.js';

describe('validateNewPassword', () => {
  it('requires a matching confirmation', () => {
    expect(() => validateNewPassword('password123', 'different123')).toThrow(/Passwords do not match/);
    expect(() => validateNewPassword('password123', '')).toThrow(/Passwords do not match/);
    expect(() => validateNewPassword('password123', 'password123')).not.toThrow();
  });

  it('does not allow confirmation to bypass the minimum password length', () => {
    expect(() => validateNewPassword('short', 'short')).toThrow(/at least 8 characters/);
  });
});
