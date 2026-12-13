import { loadConfig } from '../config/env.js';
import { migrate } from '../db/migrate.js';
import { createPool } from '../db/pool.js';
import { ensureAdmin } from './ensure-admin.js';

/** Run with: npm run seed:admin  (reads ADMIN_EMAIL and ADMIN_PASSWORD from the environment). */
const config = loadConfig();
const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
if (!ADMIN_EMAIL || !ADMIN_PASSWORD) throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD');

const db = createPool(config.databaseUrl);
await migrate(db);
await ensureAdmin(db, { email: ADMIN_EMAIL, password: ADMIN_PASSWORD, bcryptRounds: config.bcryptRounds });
await db.end();
console.log(`Admin ready: ${ADMIN_EMAIL}`);
