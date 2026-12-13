import EmbeddedPostgres from 'embedded-postgres';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

/**
 * Tests need a real PostgreSQL. In CI (and for anyone with their own server) DATABASE_URL is
 * already set and we use it. Otherwise we start a throwaway Postgres so `npm test` works anywhere.
 */
export default async function setup() {
  if (process.env.DATABASE_URL) return undefined;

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
