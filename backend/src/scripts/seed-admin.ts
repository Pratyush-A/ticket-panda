import { loadConfig } from '../config/env.js';
import { migrate } from '../db/migrate.js';
import { createPool } from '../db/pool.js';
import { ensureAdmin, readAdminEnv } from './ensure-admin.js';

/** Run with: npm run seed:admin  (reads ADMIN_EMAIL and ADMIN_PASSWORD from the environment). */
const config = loadConfig();
const { email, password } = readAdminEnv(process.env);

const db = createPool(config.databaseUrl);
await migrate(db);
await ensureAdmin(db, { email, password, bcryptRounds: config.bcryptRounds });
await db.end();
console.log(`Admin ready: ${email}`);
