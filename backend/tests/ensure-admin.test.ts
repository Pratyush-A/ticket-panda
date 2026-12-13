import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { ensureAdmin } from '../src/scripts/ensure-admin.js';
import { buildTestApp, type TestApp } from './helpers/test-app.js';

describe('ensureAdmin (the only way an admin account is made)', () => {
  let t: TestApp;
  beforeEach(async () => {
    if (t) await t.close();
    t = await buildTestApp();
  });
  afterAll(() => t.close());

  it('creates an admin who can log in', async () => {
    await ensureAdmin(t.db, { email: 'boss@example.com', password: 'long-admin-pass', bcryptRounds: 4 });
    const res = await request(t.app).post('/api/auth/login').send({ email: 'boss@example.com', password: 'long-admin-pass' });
    expect(res.status).toBe(200);
    expect(res.body.user.role).toBe('ADMIN');
  });

  it('is safe to run on every start: no duplicate, password refreshed', async () => {
    await ensureAdmin(t.db, { email: 'boss@example.com', password: 'first-password-1', bcryptRounds: 4 });
    await ensureAdmin(t.db, { email: 'Boss@Example.com', password: 'second-password-2', bcryptRounds: 4 });
    const { rows } = await t.db.query('SELECT role FROM users');
    expect(rows).toHaveLength(1);
    const res = await request(t.app).post('/api/auth/login').send({ email: 'boss@example.com', password: 'second-password-2' });
    expect(res.status).toBe(200);
  });

  it('promotes an existing normal user with that email', async () => {
    await request(t.app).post('/api/auth/register').send({ name: 'Boss', email: 'boss@example.com', password: 'password-123' });
    await ensureAdmin(t.db, { email: 'boss@example.com', password: 'new-admin-pass-1', bcryptRounds: 4 });
    const { rows } = await t.db.query('SELECT role FROM users');
    expect(rows).toEqual([{ role: 'ADMIN' }]);
  });

  it('refuses a weak password', async () => {
    await expect(ensureAdmin(t.db, { email: 'boss@example.com', password: 'short', bcryptRounds: 4 })).rejects.toThrow(/at least 8/i);
  });
});
