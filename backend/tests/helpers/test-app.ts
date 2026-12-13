import type { Express } from 'express';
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
  return { app: createApp({ db, config }), db, close: () => db.end() };
}
