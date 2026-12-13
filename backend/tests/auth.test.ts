import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { HttpError } from '../src/common/errors.js';
import { buildTestApp, type TestApp } from './helpers/test-app.js';

const PHONE = '+91 98765-43210';
const DIGITS = '919876543210';

describe('passwordless customer auth', () => {
  let t: TestApp;
  beforeEach(async () => {
    if (t) await t.close();
    t = await buildTestApp();
  });
  afterAll(() => t.close());

  const requestCode = (body: Record<string, unknown>) => request(t.app).post('/api/auth/otp/request').send(body);
  const verify = (body: Record<string, unknown>) => request(t.app).post('/api/auth/otp/verify').send(body);
  /** Moves every code for the number back in time, as if that long had passed. */
  const age = (seconds: number) => t.db.query(`UPDATE otp_codes SET created_at = created_at - make_interval(secs => $1)`, [seconds]);

  async function signUp(name = 'Asha Rao', phone = PHONE) {
    await requestCode({ purpose: 'signup', phone, name });
    return verify({ purpose: 'signup', phone, code: t.sender.last.code });
  }

  describe('asking for a code', () => {
    it('sends a 6-digit code to the number in WhatsApp form, and never returns it', async () => {
      const res = await requestCode({ purpose: 'signup', phone: PHONE, name: 'Asha Rao' });
      expect(res.status).toBe(202);
      expect(t.sender.last.phone).toBe(DIGITS);
      expect(t.sender.last.code).toMatch(/^\d{6}$/);
      expect(res.body).toMatchObject({ sent: true, expiresInSeconds: 300, resendAfterSeconds: 30 });
      expect(JSON.stringify(res.body)).not.toContain(t.sender.last.code);
    });

    it('stores only a hash of the code', async () => {
      await requestCode({ purpose: 'signup', phone: PHONE, name: 'Asha Rao' });
      const { rows } = await t.db.query('SELECT code_hash FROM otp_codes');
      expect(rows).toHaveLength(1);
      expect(rows[0].code_hash).not.toContain(t.sender.last.code);
      expect(rows[0].code_hash).toMatch(/^[0-9a-f]{64}$/);
    });

    it.each([
      ['a bad phone number', { purpose: 'signup', phone: '12345', name: 'Asha' }, 'phone'],
      ['a missing name when signing up', { purpose: 'signup', phone: PHONE }, 'name'],
      ['a blank name when signing up', { purpose: 'signup', phone: PHONE, name: '   ' }, 'name'],
    ])('rejects %s, naming the field', async (_label, body, field) => {
      const res = await requestCode(body);
      expect(res.status).toBe(400);
      expect(res.body.fields).toHaveProperty(field);
      expect(t.sender.sent).toHaveLength(0);
    });

    it('rejects an unknown purpose', async () => {
      expect((await requestCode({ purpose: 'admin', phone: PHONE })).status).toBe(400);
    });

    it('tells someone signing up with a number that already has an account', async () => {
      await signUp();
      const res = await requestCode({ purpose: 'signup', phone: '9876543210', name: 'Someone' });
      expect(res.status).toBe(409);
      expect(res.body.error).toMatch(/already has an account/i);
    });

    it('sends a code for a login with a number that has no account, and says it is a new account', async () => {
      const res = await requestCode({ purpose: 'login', phone: '+91 90000 00000' });
      expect(res.status).toBe(202);
      expect(res.body.newAccount).toBe(true);
      expect(t.sender.sent).toHaveLength(1);
      expect(t.sender.last.phone).toBe('919000000000');
      expect(t.sender.last.code).toMatch(/^\d{6}$/);
    });

    it('does not call a known number a new account', async () => {
      await signUp();
      await age(31);
      const res = await requestCode({ purpose: 'login', phone: PHONE });
      expect(res.status).toBe(202);
      expect(res.body.newAccount).toBe(false);
    });

    it('makes the person wait before asking for another code, and says how long', async () => {
      await requestCode({ purpose: 'signup', phone: PHONE, name: 'Asha' });
      const res = await requestCode({ purpose: 'signup', phone: PHONE, name: 'Asha' });
      expect(res.status).toBe(429);
      expect(res.body.retryAfterSeconds).toBeGreaterThan(0);
      expect(res.body.retryAfterSeconds).toBeLessThanOrEqual(30);
      expect(t.sender.sent).toHaveLength(1);
    });

    it('allows five codes an hour to one number and no more', async () => {
      for (let i = 0; i < 5; i++) {
        expect((await requestCode({ purpose: 'signup', phone: PHONE, name: 'Asha' })).status).toBe(202);
        await age(31);
      }
      const sixth = await requestCode({ purpose: 'signup', phone: PHONE, name: 'Asha' });
      expect(sixth.status).toBe(429);
      expect(sixth.body.retryAfterSeconds).toBeGreaterThan(30);
      expect(t.sender.sent).toHaveLength(5);
    });

    it('stops the earlier code from working once a new one is sent', async () => {
      await requestCode({ purpose: 'signup', phone: PHONE, name: 'Asha' });
      const old = t.sender.last.code;
      await age(31);
      await requestCode({ purpose: 'signup', phone: PHONE, name: 'Asha' });
      if (old !== t.sender.last.code) {
        expect((await verify({ purpose: 'signup', phone: PHONE, code: old })).status).toBe(400);
      }
      expect((await verify({ purpose: 'signup', phone: PHONE, code: t.sender.last.code })).status).toBe(201);
    });

    it('gives a clear failure and leaves nothing usable when the message cannot be sent', async () => {
      t.sender.failWith = new HttpError(502, 'We could not send the code just now.');
      const res = await requestCode({ purpose: 'signup', phone: PHONE, name: 'Asha' });
      expect(res.status).toBe(502);
      const { rows } = await t.db.query('SELECT 1 FROM otp_codes');
      expect(rows).toHaveLength(0);
      t.sender.failWith = undefined;
      expect((await requestCode({ purpose: 'signup', phone: PHONE, name: 'Asha' })).status).toBe(202);
    });
  });

  describe('signing up with the code', () => {
    it('creates the customer, returns a token, and never a password or hash', async () => {
      const res = await signUp();
      expect(res.status).toBe(201);
      expect(res.body.token).toEqual(expect.any(String));
      expect(res.body.user).toMatchObject({ name: 'Asha Rao', phone: DIGITS, role: 'USER' });
      expect(JSON.stringify(res.body)).not.toMatch(/password|hash/i);
    });

    it('creates no account until the right code is entered', async () => {
      await requestCode({ purpose: 'signup', phone: PHONE, name: 'Asha' });
      const { rows } = await t.db.query('SELECT 1 FROM users');
      expect(rows).toHaveLength(0);
    });

    it('lets the new token open the protected pages', async () => {
      const { body } = await signUp();
      const me = await request(t.app).get('/api/auth/me').set('Authorization', `Bearer ${body.token}`);
      expect(me.status).toBe(200);
      expect(me.body.user.phone).toBe(DIGITS);
    });

    it('never lets a caller choose their own role', async () => {
      await requestCode({ purpose: 'signup', phone: PHONE, name: 'Asha', role: 'ADMIN' });
      const res = await verify({ purpose: 'signup', phone: PHONE, code: t.sender.last.code, role: 'ADMIN' });
      expect(res.body.user.role).toBe('USER');
    });

    it('accepts a code only once', async () => {
      await requestCode({ purpose: 'signup', phone: PHONE, name: 'Asha' });
      const code = t.sender.last.code;
      expect((await verify({ purpose: 'signup', phone: PHONE, code })).status).toBe(201);
      const again = await verify({ purpose: 'signup', phone: PHONE, code });
      expect(again.status).toBe(400);
    });
  });

  describe('checking the code', () => {
    const wrongOf = (code: string) => (code === '000000' ? '000001' : '000000');
    const MESSAGE = 'That code is not right or has expired';

    it('refuses a wrong code with one message, and creates nothing', async () => {
      await requestCode({ purpose: 'signup', phone: PHONE, name: 'Asha' });
      const res = await verify({ purpose: 'signup', phone: PHONE, code: wrongOf(t.sender.last.code) });
      expect(res.status).toBe(400);
      expect(res.body.error).toBe(MESSAGE);
      expect((await t.db.query('SELECT 1 FROM users')).rowCount).toBe(0);
    });

    it('refuses a code in the wrong shape', async () => {
      const res = await verify({ purpose: 'signup', phone: PHONE, code: '12ab' });
      expect(res.status).toBe(400);
      expect(res.body.fields).toHaveProperty('code');
    });

    it('burns the code after five wrong tries, even for the right code afterwards', async () => {
      await requestCode({ purpose: 'signup', phone: PHONE, name: 'Asha' });
      const right = t.sender.last.code;
      for (let i = 0; i < 5; i++) {
        expect((await verify({ purpose: 'signup', phone: PHONE, code: wrongOf(right) })).status).toBe(400);
      }
      const res = await verify({ purpose: 'signup', phone: PHONE, code: right });
      expect(res.status).toBe(400);
      expect(res.body.error).toBe(MESSAGE);
    });

    it('refuses an expired code', async () => {
      await requestCode({ purpose: 'signup', phone: PHONE, name: 'Asha' });
      await t.db.query(`UPDATE otp_codes SET expires_at = now() - interval '1 second'`);
      const res = await verify({ purpose: 'signup', phone: PHONE, code: t.sender.last.code });
      expect(res.status).toBe(400);
      expect(res.body.error).toBe(MESSAGE);
    });

    it('refuses a number that never asked for a code, with the same message', async () => {
      const res = await verify({ purpose: 'login', phone: PHONE, code: '123456' });
      expect(res.status).toBe(400);
      expect(res.body.error).toBe(MESSAGE);
    });

    it('does not let a login code be used to sign up, or the other way round', async () => {
      await signUp();
      await age(31);
      await requestCode({ purpose: 'login', phone: PHONE });
      const res = await verify({ purpose: 'signup', phone: PHONE, code: t.sender.last.code });
      expect(res.status).toBe(400);
    });

    it('answers 409 if the number got an account while the code was waiting', async () => {
      await requestCode({ purpose: 'signup', phone: PHONE, name: 'Asha' });
      const code = t.sender.last.code;
      await t.db.query(`INSERT INTO users (name, phone) VALUES ('Taken', $1)`, [DIGITS]);
      const res = await verify({ purpose: 'signup', phone: PHONE, code });
      expect(res.status).toBe(409);
    });
  });

  describe('logging in with a code', () => {
    beforeEach(async () => {
      await signUp();
      await age(31);
    });

    it('returns a token for an existing customer once the right code is entered', async () => {
      await requestCode({ purpose: 'login', phone: '9876543210' });
      expect(t.sender.last.phone).toBe(DIGITS);
      const res = await verify({ purpose: 'login', phone: '9876543210', code: t.sender.last.code });
      expect(res.status).toBe(200);
      expect(res.body.user).toMatchObject({ name: 'Asha Rao', phone: DIGITS });
      expect(res.body.token).toEqual(expect.any(String));
    });

    it('does not log in on a wrong code', async () => {
      await requestCode({ purpose: 'login', phone: PHONE });
      const res = await verify({ purpose: 'login', phone: PHONE, code: t.sender.last.code === '000000' ? '000001' : '000000' });
      expect(res.status).toBe(400);
    });
  });

  describe('a new number that starts on the login screen', () => {
    const NEW = '+91 90000 00000';

    it('creates the account with the right code and a name, and signs the person in', async () => {
      await requestCode({ purpose: 'login', phone: NEW });
      const res = await verify({ purpose: 'login', phone: NEW, code: t.sender.last.code, name: 'Ravi Kumar' });
      expect(res.status).toBe(201);
      expect(res.body.user).toMatchObject({ name: 'Ravi Kumar', phone: '919000000000', role: 'USER' });
      expect(res.body.token).toEqual(expect.any(String));
      expect(await t.db.query(`SELECT 1 FROM users WHERE phone = '919000000000'`).then((r) => r.rowCount)).toBe(1);
    });

    it('asks for a name, and keeps the code usable, when none was given', async () => {
      await requestCode({ purpose: 'login', phone: NEW });
      const code = t.sender.last.code;
      const missing = await verify({ purpose: 'login', phone: NEW, code });
      expect(missing.status).toBe(400);
      expect(missing.body.fields.name).toMatch(/name/i);
      expect(await t.db.query(`SELECT 1 FROM users WHERE phone = '919000000000'`).then((r) => r.rowCount)).toBe(0);
      const ok = await verify({ purpose: 'login', phone: NEW, code, name: 'Ravi Kumar' });
      expect(ok.status).toBe(201);
    });

    it('creates nothing when the code is wrong', async () => {
      await requestCode({ purpose: 'login', phone: NEW });
      const wrong = t.sender.last.code === '000000' ? '000001' : '000000';
      const res = await verify({ purpose: 'login', phone: NEW, code: wrong, name: 'Ravi Kumar' });
      expect(res.status).toBe(400);
      expect(await t.db.query(`SELECT 1 FROM users WHERE phone = '919000000000'`).then((r) => r.rowCount)).toBe(0);
    });

    it('ignores a name for a number that already has an account', async () => {
      await signUp('Asha Rao');
      await age(31);
      await requestCode({ purpose: 'login', phone: PHONE });
      const res = await verify({ purpose: 'login', phone: PHONE, code: t.sender.last.code, name: 'Someone Else' });
      expect(res.status).toBe(200);
      expect(res.body.user.name).toBe('Asha Rao');
    });

    it('still limits how often codes can be asked for a new number', async () => {
      await requestCode({ purpose: 'login', phone: NEW });
      const again = await requestCode({ purpose: 'login', phone: NEW });
      expect(again.status).toBe(429);
    });
  });

  describe('the admin password login', () => {
    it('cannot be used to get into a customer account, because customers have no password', async () => {
      await signUp();
      const byPhone = await request(t.app).post('/api/auth/login').send({ email: DIGITS, password: 'anything-1' });
      expect(byPhone.status).toBe(401);
      expect(byPhone.body.error).toBe('Email or password is incorrect');
    });

    it('gives the same 401 for a wrong password and an unknown email', async () => {
      await t.db.query(`INSERT INTO users (name, email, password_hash, role) VALUES ('Admin', 'admin@example.com', 'x', 'ADMIN')`);
      const wrong = await request(t.app).post('/api/auth/login').send({ email: 'admin@example.com', password: 'wrong-password' });
      const unknown = await request(t.app).post('/api/auth/login').send({ email: 'nobody@example.com', password: 'whatever-1' });
      expect(wrong.status).toBe(401);
      expect(wrong.body.error).toBe(unknown.body.error);
    });

    it('no longer offers password sign-up', async () => {
      const res = await request(t.app).post('/api/auth/register').send({ name: 'A', email: 'a@b.co', password: 'password-123' });
      expect(res.status).toBe(404);
    });
  });

  describe('GET /api/auth/me (a protected route)', () => {
    it('answers 401 without a token and with a garbage token', async () => {
      expect((await request(t.app).get('/api/auth/me')).status).toBe(401);
      const bad = await request(t.app).get('/api/auth/me').set('Authorization', 'Bearer garbage');
      expect(bad.status).toBe(401);
    });
  });
});
