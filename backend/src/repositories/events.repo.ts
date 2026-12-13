import type { Db } from '../db/pool.js';

export interface EventRow {
  id: number;
  code: string;
  name: string;
  venue: string;
  category: string;
  starts_at: Date;
  price_paise: number;
  seats_available: number;
}

export interface NewEvent {
  code: string;
  name: string;
  venue: string;
  category: string;
  startsAt: string;
  pricePaise: number;
  seatsAvailable: number;
}

export type EventChanges = Partial<Omit<NewEvent, 'seatsAvailable'>>;

export interface SearchFilters {
  name?: string;
  venue?: string;
  category?: string;
  from?: string;
  to?: string;
  minPrice?: number;
  maxPrice?: number;
}

const UNIQUE_VIOLATION = '23505';
// RESTRICT reports 23001; a plain foreign key reports 23503. Either means rows still point at this event.
const BLOCKED_BY_REFERENCE = ['23001', '23503'];

/** Only SQL lives here. */
export class EventsRepo {
  constructor(private readonly db: Db) {}

  /** Returns undefined when the code is taken: the unique index decides, so racing creates cannot both win. */
  async create(e: NewEvent): Promise<EventRow | undefined> {
    const { rows } = await this.db.query<EventRow>(
      `INSERT INTO events (code, name, venue, category, starts_at, price_paise, seats_available)
       VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT DO NOTHING RETURNING *`,
      [e.code, e.name, e.venue, e.category, e.startsAt, e.pricePaise, e.seatsAvailable],
    );
    return rows[0];
  }

  async findById(id: number): Promise<EventRow | undefined> {
    const { rows } = await this.db.query<EventRow>('SELECT * FROM events WHERE id = $1', [id]);
    return rows[0];
  }

  /** Upcoming events matching every filter that was given, soonest first. */
  async search(f: SearchFilters): Promise<EventRow[]> {
    const where = ['starts_at > now()'];
    const args: unknown[] = [];
    const add = (sql: string, value: unknown) => {
      args.push(value);
      where.push(sql.replace('?', `$${args.length}`));
    };
    if (f.name) add(`name ILIKE '%' || ? || '%'`, f.name);
    if (f.venue) add(`venue ILIKE '%' || ? || '%'`, f.venue);
    if (f.category) add('category = ?', f.category);
    if (f.from) add('starts_at >= ?', f.from);
    if (f.to) add('starts_at <= ?', f.to);
    if (f.minPrice !== undefined) add('price_paise >= ?', f.minPrice);
    if (f.maxPrice !== undefined) add('price_paise <= ?', f.maxPrice);
    const { rows } = await this.db.query<EventRow>(
      `SELECT * FROM events WHERE ${where.join(' AND ')} ORDER BY starts_at, id`,
      args,
    );
    return rows;
  }

  /** Returns 'duplicate' if the new code clashes with another event, undefined if the event does not exist. */
  async update(id: number, c: EventChanges): Promise<EventRow | 'duplicate' | undefined> {
    try {
      const { rows } = await this.db.query<EventRow>(
        `UPDATE events SET
           code = COALESCE($2, code), name = COALESCE($3, name), venue = COALESCE($4, venue),
           category = COALESCE($5, category), starts_at = COALESCE($6, starts_at),
           price_paise = COALESCE($7, price_paise)
         WHERE id = $1 RETURNING *`,
        [id, c.code, c.name, c.venue, c.category, c.startsAt, c.pricePaise],
      );
      return rows[0];
    } catch (err) {
      if ((err as { code?: string }).code === UNIQUE_VIOLATION) return 'duplicate';
      throw err;
    }
  }

  /** Returns 'has_bookings' when the foreign key blocks the delete, false when there is no such event. */
  async delete(id: number): Promise<boolean | 'has_bookings'> {
    try {
      const result = await this.db.query('DELETE FROM events WHERE id = $1', [id]);
      return result.rowCount === 1;
    } catch (err) {
      if (BLOCKED_BY_REFERENCE.includes((err as { code?: string }).code ?? '')) return 'has_bookings';
      throw err;
    }
  }

  /** One atomic UPDATE, so two admins adding seats at once never overwrite each other. */
  async addSeats(id: number, seats: number): Promise<EventRow | undefined> {
    const { rows } = await this.db.query<EventRow>(
      'UPDATE events SET seats_available = seats_available + $2 WHERE id = $1 RETURNING *',
      [id, seats],
    );
    return rows[0];
  }
}
