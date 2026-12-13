import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildTestApp, type TestApp } from './helpers/test-app.js';

describe('database exposure', () => {
  let t: TestApp;
  beforeAll(async () => {
    t = await buildTestApp();
  });
  afterAll(async () => {
    await t.close();
  });

  // Supabase publishes every public table through its own web API. Row Level Security with no
  // policies means that API returns nothing; the server itself connects as a role that bypasses it.
  it('has row level security on for every table', async () => {
    const { rows } = await t.db.query(
      `SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND NOT rowsecurity ORDER BY tablename`,
    );
    expect(rows.map((r) => r.tablename)).toEqual([]);
  });
});
