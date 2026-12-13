import type { Db } from '../db/pool.js';

export interface UserRow {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  role: 'USER' | 'ADMIN';
}

/** Only SQL lives here. Rules about users live in the service. */
export class UsersRepo {
  constructor(private readonly db: Db) {}

  async findByEmail(email: string): Promise<UserRow | undefined> {
    const { rows } = await this.db.query<UserRow>('SELECT * FROM users WHERE lower(email) = lower($1)', [email]);
    return rows[0];
  }

  async findById(id: number): Promise<UserRow | undefined> {
    const { rows } = await this.db.query<UserRow>('SELECT * FROM users WHERE id = $1', [id]);
    return rows[0];
  }

  /** Returns undefined if the email is taken (the unique index decides, so two racing sign-ups cannot both win). */
  async create(name: string, email: string, passwordHash: string): Promise<UserRow | undefined> {
    const { rows } = await this.db.query<UserRow>(
      `INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3)
       ON CONFLICT DO NOTHING RETURNING *`,
      [name, email, passwordHash],
    );
    return rows[0];
  }
}
