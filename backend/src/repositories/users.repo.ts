import type { Db } from '../db/pool.js';

export interface UserRow {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  password_hash: string | null;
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

  async findByPhone(phone: string): Promise<UserRow | undefined> {
    const { rows } = await this.db.query<UserRow>('SELECT * FROM users WHERE phone = $1', [phone]);
    return rows[0];
  }

  /** A customer has a name and a verified phone number and no password. Returns undefined if the number already has an account. */
  async createCustomer(name: string, phone: string): Promise<UserRow | undefined> {
    const { rows } = await this.db.query<UserRow>(
      `INSERT INTO users (name, phone) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING *`,
      [name, phone],
    );
    return rows[0];
  }
}
