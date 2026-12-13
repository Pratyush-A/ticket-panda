import { describe, expect, it } from 'vitest';
import { readAdminEnv } from '../src/scripts/ensure-admin.js';

describe('readAdminEnv', () => {
  it('strips the stray spaces and newlines that get pasted into a dashboard value', () => {
    expect(readAdminEnv({ ADMIN_EMAIL: ' admin@gmail.com\n', ADMIN_PASSWORD: 'secret-pass\r\n' })).toEqual({
      email: 'admin@gmail.com',
      password: 'secret-pass',
    });
  });

  it('keeps spaces inside the password', () => {
    expect(readAdminEnv({ ADMIN_EMAIL: 'a@b.co', ADMIN_PASSWORD: 'two words here' }).password).toBe('two words here');
  });

  it('refuses a missing or blank email or password', () => {
    expect(() => readAdminEnv({ ADMIN_PASSWORD: 'long-enough' })).toThrow(/ADMIN_EMAIL/);
    expect(() => readAdminEnv({ ADMIN_EMAIL: '  ', ADMIN_PASSWORD: 'long-enough' })).toThrow(/ADMIN_EMAIL/);
    expect(() => readAdminEnv({ ADMIN_EMAIL: 'a@b.co' })).toThrow(/ADMIN_PASSWORD/);
  });
});
