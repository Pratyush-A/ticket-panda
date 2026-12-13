import EmbeddedPostgres from 'embedded-postgres';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

/**
 * Tests need a real PostgreSQL. In CI (and for anyone with their own server) DATABASE_URL is
 * already set and we use it. Otherwise we start a throwaway Postgres so `npm test` works anywhere.
 */
export default async function setup() {
  if (process.env.DATABASE_URL) {
    // The tests empty tables on every run, so they must never touch a hosted database such as Supabase.
    const host = new URL(process.env.DATABASE_URL).hostname;
    if (!['localhost', '127.0.0.1', '::1'].includes(host)) {
      throw new Error(`Refusing to run tests against ${host}: tests wipe tables. Unset DATABASE_URL to use a throwaway local database.`);
    }
    return undefined;
  }

  const dir = mkdtempSync(path.join(tmpdir(), 'ticketpanda-pg-'));
  const port = 54329;
  const pg = new EmbeddedPostgres({ databaseDir: dir, user: 'app', password: 'app', port, persistent: false });
  await pg.initialise();
  await pg.start();
  await pg.createDatabase('app_test');
  process.env.DATABASE_URL = `postgresql://app:app@localhost:${port}/app_test`;

  return async () => {
    await pg.stop();
    rmSync(dir, { recursive: true, force: true });
  };
}
