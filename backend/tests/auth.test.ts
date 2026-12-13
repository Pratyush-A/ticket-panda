import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { buildTestApp, type TestApp } from './helpers/test-app.js';

const valid = { name: 'Asha Rao', email: 'asha@example.com', password: 'correct-horse-9' };

describe('auth', () => {
  let t: TestApp;
  beforeEach(async () => {
    if (t) await t.close();
    t = await buildTestApp();
  });
  afterAll(() => t.close());

  describe('POST /api/auth/register', () => {
    it('creates a user and returns a token, never the password or its hash', async () => {
      const res = await request(t.app).post('/api/auth/register').send(valid);
      expect(res.status).toBe(201);
      expect(res.body.token).toEqual(expect.any(String));
      expect(res.body.user).toMatchObject({ name: 'Asha Rao', email: 'asha@example.com', role: 'USER' });
      expect(JSON.stringify(res.body)).not.toMatch(/password|hash/i);
    });

    it('rejects an email that already exists, whatever its letter case', async () => {
      await request(t.app).post('/api/auth/register').send(valid);
      const res = await request(t.app).post('/api/auth/register').send({ ...valid, email: 'ASHA@Example.com' });
      expect(res.status).toBe(409);
      expect(res.body.error).toMatch(/already/i);
    });

    it.each([
      ['a bad email', { ...valid, email: 'not-an-email' }, 'email'],
      ['a password under 8 characters', { ...valid, password: 'short' }, 'password'],
      ['a missing name', { email: valid.email, password: valid.password }, 'name'],
    ])('rejects %s with a message about the field', async (_label, body, field) => {
      const res = await request(t.app).post('/api/auth/register').send(body);
      expect(res.status).toBe(400);
      expect(res.body.fields).toHaveProperty(field);
    });

    it('never lets a caller choose their own role', async () => {
      const res = await request(t.app).post('/api/auth/register').send({ ...valid, role: 'ADMIN' });
      expect(res.status).toBe(201);
      expect(res.body.user.role).toBe('USER');
    });

    it('stores a hash, not the password', async () => {
      await request(t.app).post('/api/auth/register').send(valid);
      const { rows } = await t.db.query('SELECT password_hash FROM users');
      expect(rows[0].password_hash).not.toBe(valid.password);
      expect(rows[0].password_hash).toMatch(/^\$2[aby]\$/);
    });
  });

  describe('POST /api/auth/login', () => {
    beforeEach(async () => {
      await request(t.app).post('/api/auth/register').send(valid);
    });

    it('returns a token for the right credentials, email letter case ignored', async () => {
      const res = await request(t.app).post('/api/auth/login').send({ email: 'ASHA@example.com', password: valid.password });
      expect(res.status).toBe(200);
      expect(res.body.token).toEqual(expect.any(String));
    });

    it('gives the same 401 message for a wrong password and an unknown email', async () => {
      const wrongPassword = await request(t.app).post('/api/auth/login').send({ email: valid.email, password: 'wrong-password' });
      const unknownEmail = await request(t.app).post('/api/auth/login').send({ email: 'nobody@example.com', password: 'whatever-1' });
      expect(wrongPassword.status).toBe(401);
      expect(unknownEmail.status).toBe(401);
      expect(wrongPassword.body.error).toBe(unknownEmail.body.error);
    });
  });

  describe('GET /api/auth/me (a protected route)', () => {
    it('answers 401 without a token and with a garbage token', async () => {
      expect((await request(t.app).get('/api/auth/me')).status).toBe(401);
      const bad = await request(t.app).get('/api/auth/me').set('Authorization', 'Bearer garbage');
      expect(bad.status).toBe(401);
    });

    it('returns the logged-in user for a valid token', async () => {
      const { body } = await request(t.app).post('/api/auth/register').send(valid);
      const res = await request(t.app).get('/api/auth/me').set('Authorization', `Bearer ${body.token}`);
      expect(res.status).toBe(200);
      expect(res.body.user.email).toBe(valid.email);
    });
  });
});
