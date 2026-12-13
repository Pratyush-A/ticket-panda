import bcrypt from 'bcryptjs';
import type { Express } from 'express';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { loadConfig } from '../../src/config/env.js';
import { migrate } from '../../src/db/migrate.js';
import { createPool, type Db } from '../../src/db/pool.js';

export interface TestApp {
  app: Express;
  db: Db;
  close: () => Promise<void>;
}

/** Builds the app against the real test database and empties every table first. */
export async function buildTestApp(): Promise<TestApp> {
  const config = loadConfig();
  const db = createPool(config.databaseUrl);
  await migrate(db);
  await db.query('TRUNCATE users RESTART IDENTITY CASCADE');
  // Events and bookings are emptied too once their tables exist.
  const tables = await db.query(`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename IN ('events','bookings')`);
  if (tables.rowCount) await db.query(`TRUNCATE ${tables.rows.map((r) => r.tablename).join(', ')} RESTART IDENTITY CASCADE`);
  return { app: createApp({ db, config }), db, close: () => db.end() };
}

/** Registers a normal user and returns their token. */
export async function userToken(t: TestApp, email = 'user@example.com'): Promise<string> {
  const res = await request(t.app).post('/api/auth/register').send({ name: 'Test User', email, password: 'password-123' });
  return res.body.token;
}

/** Admins cannot self-register, so insert one directly (as the seed script does) and log in. */
export async function adminToken(t: TestApp): Promise<string> {
  const hash = await bcrypt.hash('admin-password-1', 4);
  await t.db.query(`INSERT INTO users (name, email, password_hash, role) VALUES ('Admin', 'admin@example.com', $1, 'ADMIN')`, [hash]);
  const res = await request(t.app).post('/api/auth/login').send({ email: 'admin@example.com', password: 'admin-password-1' });
  return res.body.token;
}

export const daysFromNow = (days: number): string => new Date(Date.now() + days * 86_400_000).toISOString();

export const eventBody = (overrides: Record<string, unknown> = {}) => ({
  code: 'ROCK-001',
  name: 'Rock Night',
  venue: 'City Arena',
  category: 'concert',
  startsAt: daysFromNow(10),
  pricePaise: 50_000,
  seatsAvailable: 100,
  ...overrides,
});
