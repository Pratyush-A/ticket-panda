import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { Express } from 'express';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { loadConfig } from '../../src/config/env.js';
import { migrate } from '../../src/db/migrate.js';
import { createPool, type Db } from '../../src/db/pool.js';
import { FakeOtpSender } from './fake-sender.js';

export interface TestApp {
  app: Express;
  db: Db;
  sender: FakeOtpSender;
  close: () => Promise<void>;
}

/** Builds the app against the real test database and empties every table first. */
export async function buildTestApp(): Promise<TestApp> {
  const config = loadConfig();
  const db = createPool(config.databaseUrl);
  await migrate(db);
  await db.query('TRUNCATE users RESTART IDENTITY CASCADE');
  // Events, bookings and sent codes are emptied too once their tables exist.
  const tables = await db.query(`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename IN ('events','bookings','otp_codes')`);
  if (tables.rowCount) await db.query(`TRUNCATE ${tables.rows.map((r) => r.tablename).join(', ')} RESTART IDENTITY CASCADE`);
  const sender = new FakeOtpSender();
  return { app: createApp({ db, config, otpSender: sender }), db, sender, close: () => db.end() };
}

/** Creates a normal customer straight in the database (the label only keeps phone numbers apart) and returns a token. */
export async function userToken(t: TestApp, phone = '919876500001'): Promise<string> {
  const { rows } = await t.db.query(
    `INSERT INTO users (name, phone) VALUES ('Test User', $1) ON CONFLICT (phone) DO UPDATE SET name = users.name RETURNING id, role`,
    [phone],
  );
  return jwt.sign({ sub: String(rows[0].id), role: rows[0].role }, loadConfig().jwtSecret, { expiresIn: '1h' });
}

/** Admins cannot self-register, so insert one directly (as the seed script does) and log in. */
export async function adminToken(t: TestApp): Promise<string> {
  const hash = await bcrypt.hash('admin-password-1', 4);
  await t.db.query(`INSERT INTO users (name, email, password_hash, role) VALUES ('Admin', 'admin@example.com', $1, 'ADMIN')`, [hash]);
  const res = await request(t.app).post('/api/auth/login').send({ email: 'admin@example.com', password: 'admin-password-1' });
  return res.body.token;
}

export const daysFromNow = (days: number): string => new Date(Date.now() + days * 86_400_000).toISOString();

export const venueBody = (overrides: Record<string, unknown> = {}) => ({
  name: 'City Arena',
  addressLine1: '12 MG Road',
  addressLine2: 'Near Trinity Circle',
  addressLine3: '',
  city: 'Bengaluru',
  state: 'Karnataka',
  pincode: '560001',
  ...overrides,
});

export const sectionBody = (overrides: Record<string, unknown> = {}) => ({
  name: 'General',
  seats: 100,
  pricePaise: 50_000,
  groupPrices: [] as { minTickets: number; pricePaise: number }[],
  ...overrides,
});

/** A valid new event. The code is never sent: the server makes it. Pass `venue` or `sections` to replace those parts. */
export const eventBody = (overrides: Record<string, unknown> = {}) => ({
  name: 'Rock Night',
  category: 'concert',
  startsAt: daysFromNow(10),
  venue: venueBody(),
  sections: [sectionBody()],
  ...overrides,
});

/** A tiny but real 1x1 PNG, as a data URL, for thumbnail tests. */
export const PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
