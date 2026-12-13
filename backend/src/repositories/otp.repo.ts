import type { Db } from '../db/pool.js';

export interface OtpRow {
  id: number;
  phone: string;
  purpose: 'signup' | 'login';
  name: string | null;
  code_hash: string;
  attempts: number;
}

export const MAX_ATTEMPTS = 5;

/** Only SQL lives here. Every time comparison uses the database clock, so the app and database never disagree. */
export class OtpRepo {
  constructor(private readonly db: Db) {}

  /** Seconds until this number may ask again (0 if it may now), and how many codes it asked for in the last hour. */
  async recentActivity(phone: string, cooldownSeconds: number): Promise<{ waitSeconds: number; lastHour: number; hourFreesInSeconds: number }> {
    const { rows } = await this.db.query(
      `SELECT
         COALESCE(GREATEST(CEIL($2 - EXTRACT(EPOCH FROM (now() - MAX(created_at)))), 0), 0)::int AS wait,
         COUNT(*) FILTER (WHERE created_at > now() - interval '1 hour')::int AS last_hour,
         COALESCE(CEIL(3600 - EXTRACT(EPOCH FROM (now() - MIN(created_at) FILTER (WHERE created_at > now() - interval '1 hour')))), 0)::int AS frees
       FROM otp_codes WHERE phone = $1`,
      [phone, cooldownSeconds],
    );
    return { waitSeconds: rows[0].wait, lastHour: rows[0].last_hour, hourFreesInSeconds: rows[0].frees };
  }

  /** A new code replaces any earlier one for the same number and purpose. */
  async create(phone: string, purpose: string, name: string | null, codeHash: string, ttlSeconds: number): Promise<number> {
    await this.db.query(`UPDATE otp_codes SET consumed_at = now() WHERE phone = $1 AND purpose = $2 AND consumed_at IS NULL`, [phone, purpose]);
    const { rows } = await this.db.query(
      `INSERT INTO otp_codes (phone, purpose, name, code_hash, expires_at)
       VALUES ($1, $2, $3, $4, now() + make_interval(secs => $5)) RETURNING id`,
      [phone, purpose, name, codeHash, ttlSeconds],
    );
    return rows[0].id;
  }

  /** Used when the message could not be sent, so a code nobody received does not count against the person. */
  async remove(id: number): Promise<void> {
    await this.db.query('DELETE FROM otp_codes WHERE id = $1', [id]);
  }

  async findActive(phone: string, purpose: string): Promise<OtpRow | undefined> {
    const { rows } = await this.db.query<OtpRow>(
      `SELECT id, phone, purpose, name, code_hash, attempts FROM otp_codes
       WHERE phone = $1 AND purpose = $2 AND consumed_at IS NULL AND expires_at > now() AND attempts < $3
       ORDER BY id DESC LIMIT 1`,
      [phone, purpose, MAX_ATTEMPTS],
    );
    return rows[0];
  }

  async addFailedAttempt(id: number): Promise<number> {
    const { rows } = await this.db.query('UPDATE otp_codes SET attempts = attempts + 1 WHERE id = $1 RETURNING attempts', [id]);
    return rows[0]?.attempts ?? MAX_ATTEMPTS;
  }

  /** True only for the one caller that wins, so a code can be used once even if two requests race. */
  async consume(id: number): Promise<boolean> {
    const { rowCount } = await this.db.query('UPDATE otp_codes SET consumed_at = now() WHERE id = $1 AND consumed_at IS NULL', [id]);
    return rowCount === 1;
  }
}
