import bcrypt from 'bcryptjs';
import type { Db } from '../db/pool.js';

export interface AdminInput {
  email: string;
  password: string;
  bcryptRounds: number;
}

/**
 * Makes sure one admin account exists. Admins are never created through the public register
 * endpoint, so this script is the only way in. Safe to run on every deploy.
 */
export async function ensureAdmin(db: Db, { email, password, bcryptRounds }: AdminInput): Promise<void> {
  if (password.length < 8) throw new Error('ADMIN_PASSWORD must be at least 8 characters');
  const hash = await bcrypt.hash(password, bcryptRounds);
  await db.query(
    `INSERT INTO users (name, email, password_hash, role) VALUES ('Admin', $1, $2, 'ADMIN')
     ON CONFLICT (lower(email)) DO UPDATE SET password_hash = EXCLUDED.password_hash, role = 'ADMIN'`,
    [email, hash],
  );
}

/**
 * Reads the admin settings from the environment. Dashboards often keep a stray space or newline
 * from a paste, which would become part of the email and lock the admin out, so both ends are trimmed.
 */
export function readAdminEnv(env: Record<string, string | undefined>): { email: string; password: string } {
  const email = env.ADMIN_EMAIL?.trim();
  const password = env.ADMIN_PASSWORD?.trim();
  if (!email) throw new Error('Set ADMIN_EMAIL');
  if (!password) throw new Error('Set ADMIN_PASSWORD');
  return { email, password };
}
