import { randomInt } from 'node:crypto';
import type { Db } from '../db/pool.js';
import { checkImage, type EventChanges, type NewEvent, type SearchFilters } from '../events/schema.js';

export interface SectionView {
  id: number;
  name: string;
  seatsAvailable: number;
  pricePaise: number;
  groupPrices: { tickets: number; totalPaise: number }[];
}

export interface EventRow {
  id: number;
  code: string;
  name: string;
  venue: string;
  address_line1: string;
  address_line2: string;
  address_line3: string;
  city: string;
  state: string;
  pincode: string;
  category: string;
  /** The screen a movie runs on (1 to 3); null for every other kind of event. */
  screen: number | null;
  trailer_url: string | null;
  starts_at: Date;
  thumbnail_updated_at: Date | null;
  sections: SectionView[];
}

export interface SeatMapRow {
  screen: number;
  layers: { sectionId: number; name: string }[];
  taken: string[];
}

// RESTRICT reports 23001; a plain foreign key reports 23503. Either means rows still point at this event.
const BLOCKED_BY_REFERENCE = ['23001', '23503'];
const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** An event with its sections and their group prices in one query. The thumbnail bytes are left out. */
const SELECT_EVENTS = `
  SELECT e.id, e.code, e.name, e.venue, e.address_line1, e.address_line2, e.address_line3, e.city, e.state, e.pincode,
         e.category, e.screen, e.trailer_url, e.starts_at, e.thumbnail_updated_at,
         COALESCE((
           SELECT json_agg(json_build_object(
                    'id', s.id, 'name', s.name, 'seatsAvailable', s.seats_available, 'pricePaise', s.price_paise,
                    'groupPrices', COALESCE((SELECT json_agg(json_build_object('tickets', t.tickets, 'totalPaise', t.total_paise) ORDER BY t.tickets)
                                             FROM section_price_tiers t WHERE t.section_id = s.id), '[]'::json)
                  ) ORDER BY s.position, s.id)
           FROM event_sections s WHERE s.event_id = e.id
         ), '[]'::json) AS sections
  FROM events e`;

export type UpdateResult = EventRow | 'no_event' | 'no_section';

/** Only SQL lives here. */
export class EventsRepo {
  constructor(private readonly db: Db) {}

  /** The code comes from a sequence, so it is unique by construction and never reused; the letters make it hard to guess. */
  async create(e: NewEvent): Promise<EventRow> {
    const eventId = await this.insertEvent(e);
    // Read back after the connection is given back, so many creates at once cannot use up the pool waiting on each other.
    return (await this.findById(eventId))!;
  }

  private async insertEvent(e: NewEvent): Promise<number> {
    const client = await this.db.connect();
    try {
      await client.query('BEGIN');
      const seq = (await client.query<{ n: string }>(`SELECT nextval('event_code_seq') AS n`)).rows[0]!.n;
      const suffix = Array.from({ length: 3 }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join('');
      const code = `TP-${seq.padStart(5, '0')}-${suffix}`;
      const image = e.thumbnail ? checkImage(e.thumbnail) : undefined;
      const { rows } = await client.query<{ id: number }>(
        `INSERT INTO events (code, name, venue, address_line1, address_line2, address_line3, city, state, pincode, category, starts_at,
                             thumbnail, thumbnail_type, thumbnail_updated_at, screen, trailer_url)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, CASE WHEN $12::bytea IS NULL THEN NULL ELSE now() END, $14, $15) RETURNING id`,
        [code, e.name, e.venue.name, e.venue.addressLine1, e.venue.addressLine2, e.venue.addressLine3, e.venue.city, e.venue.state, e.venue.pincode,
         e.category, e.startsAt, typeof image === 'object' ? image.data : null, typeof image === 'object' ? image.type : null, e.category === 'movie' ? e.screen : null, e.category === 'movie' ? (e.trailerUrl ?? null) : null],
      );
      const eventId = rows[0]!.id;
      for (const [position, s] of e.sections.entries()) {
        const section = await client.query<{ id: number }>(
          'INSERT INTO event_sections (event_id, name, position, seats_available, price_paise) VALUES ($1, $2, $3, $4, $5) RETURNING id',
          [eventId, s.name, position, s.seats, s.pricePaise],
        );
        for (const tier of s.groupPrices) {
          await client.query('INSERT INTO section_price_tiers (section_id, tickets, total_paise) VALUES ($1, $2, $3)', [section.rows[0]!.id, tier.tickets, tier.totalPaise]);
        }
      }
      await client.query('COMMIT');
      return eventId;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async findById(id: number): Promise<EventRow | undefined> {
    const { rows } = await this.db.query<EventRow>(`${SELECT_EVENTS} WHERE e.id = $1`, [id]);
    return rows[0];
  }

  /** Upcoming events matching every filter that was given, soonest first. */
  async search(f: SearchFilters): Promise<EventRow[]> {
    const where = ['e.starts_at > now()'];
    const args: unknown[] = [];
    const arg = (value: unknown) => `$${args.push(value)}`;
    if (f.name) where.push(`e.name ILIKE '%' || ${arg(f.name)} || '%'`);
    if (f.venue) where.push(`e.venue ILIKE '%' || ${arg(f.venue)} || '%'`);
    if (f.city) where.push(`lower(e.city) = lower(${arg(f.city)})`);
    if (f.state) where.push(`lower(e.state) = lower(${arg(f.state)})`);
    if (f.category) where.push(`e.category = ${arg(f.category)}`);
    if (f.from) where.push(`e.starts_at >= ${arg(f.from)}`);
    if (f.to) where.push(`e.starts_at <= ${arg(f.to)}`);
    // The price range is about the single-ticket price, and one section must fit both ends.
    const price: string[] = [];
    if (f.minPrice !== undefined) price.push(`s.price_paise >= ${arg(f.minPrice)}`);
    if (f.maxPrice !== undefined) price.push(`s.price_paise <= ${arg(f.maxPrice)}`);
    if (price.length) where.push(`EXISTS (SELECT 1 FROM event_sections s WHERE s.event_id = e.id AND ${price.join(' AND ')})`);
    const { rows } = await this.db.query<EventRow>(`${SELECT_EVENTS} WHERE ${where.join(' AND ')} ORDER BY e.starts_at, e.id`, args);
    return rows;
  }

  /** The cities and states that have upcoming events, for the filter lists. */
  async filterOptions(): Promise<{ cities: string[]; states: string[] }> {
    const list = async (column: 'city' | 'state') =>
      (await this.db.query<{ v: string }>(`SELECT DISTINCT ${column} AS v FROM events WHERE starts_at > now() AND ${column} <> '' ORDER BY ${column}`)).rows.map((r) => r.v);
    return { cities: await list('city'), states: await list('state') };
  }

  async update(id: number, c: EventChanges): Promise<UpdateResult> {
    const outcome = await this.applyChanges(id, c);
    return outcome === 'ok' ? (await this.findById(id))! : outcome;
  }

  private async applyChanges(id: number, c: EventChanges): Promise<'ok' | 'no_event' | 'no_section'> {
    const client = await this.db.connect();
    try {
      await client.query('BEGIN');
      const exists = await client.query('SELECT 1 FROM events WHERE id = $1 FOR UPDATE', [id]);
      if (!exists.rowCount) {
        await client.query('ROLLBACK');
        return 'no_event';
      }
      const sets: string[] = [];
      const args: unknown[] = [id];
      const set = (column: string, value: unknown) => sets.push(`${column} = $${args.push(value)}`);
      if (c.name !== undefined) set('name', c.name);
      if (c.category !== undefined) set('category', c.category);
      if (c.startsAt !== undefined) set('starts_at', c.startsAt);
      if (c.screen !== undefined) set('screen', c.screen);
      if (c.trailerUrl !== undefined) set('trailer_url', c.trailerUrl);
      if (c.venue) {
        set('venue', c.venue.name);
        set('address_line1', c.venue.addressLine1);
        set('address_line2', c.venue.addressLine2);
        set('address_line3', c.venue.addressLine3);
        set('city', c.venue.city);
        set('state', c.venue.state);
        set('pincode', c.venue.pincode);
      }
      if (c.thumbnail === null) sets.push('thumbnail = NULL', 'thumbnail_type = NULL', 'thumbnail_updated_at = NULL');
      else if (c.thumbnail !== undefined) {
        const image = checkImage(c.thumbnail);
        if (typeof image === 'object') {
          set('thumbnail', image.data);
          set('thumbnail_type', image.type);
          sets.push('thumbnail_updated_at = now()');
        }
      }
      if (sets.length) await client.query(`UPDATE events SET ${sets.join(', ')} WHERE id = $1`, args);

      for (const s of c.sections ?? []) {
        const found = await client.query('UPDATE event_sections SET price_paise = $3 WHERE id = $2 AND event_id = $1 RETURNING id', [id, s.id, s.pricePaise]);
        if (!found.rowCount) {
          await client.query('ROLLBACK');
          return 'no_section';
        }
        await client.query('DELETE FROM section_price_tiers WHERE section_id = $1', [s.id]);
        for (const tier of s.groupPrices) {
          await client.query('INSERT INTO section_price_tiers (section_id, tickets, total_paise) VALUES ($1, $2, $3)', [s.id, tier.tickets, tier.totalPaise]);
        }
      }
      await client.query('COMMIT');
      return 'ok';
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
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

  /** One atomic UPDATE, so two admins adding seats at once never overwrite each other. Undefined if the section is not this event's. */
  async addSeats(eventId: number, sectionId: number, seats: number): Promise<EventRow | undefined> {
    const done = await this.db.query('UPDATE event_sections SET seats_available = seats_available + $3 WHERE id = $2 AND event_id = $1', [eventId, sectionId, seats]);
    return done.rowCount ? this.findById(eventId) : undefined;
  }

  /** The three layers of a movie and which seats are taken right now. Undefined when the event is not a movie. */
  async seatMap(id: number): Promise<SeatMapRow | undefined> {
    const event = await this.db.query<{ screen: number }>(`SELECT screen FROM events WHERE id = $1 AND category = 'movie'`, [id]);
    if (!event.rowCount) return undefined;
    const layers = await this.db.query<{ sectionId: number; name: string }>('SELECT id AS "sectionId", name FROM event_sections WHERE event_id = $1 ORDER BY position, id', [id]);
    const taken = await this.db.query<{ seat: string }>(
      'SELECT seat FROM booked_seats WHERE event_id = $1 AND released_at IS NULL ORDER BY substr(seat, 1, 1), substr(seat, 2)::int',
      [id],
    );
    return { screen: event.rows[0]!.screen, layers: layers.rows, taken: taken.rows.map((r) => r.seat) };
  }

  async thumbnail(id: number): Promise<{ type: string; data: Buffer } | undefined> {
    const { rows } = await this.db.query<{ thumbnail: Buffer; thumbnail_type: string }>('SELECT thumbnail, thumbnail_type FROM events WHERE id = $1 AND thumbnail IS NOT NULL', [id]);
    return rows[0] ? { type: rows[0].thumbnail_type, data: rows[0].thumbnail } : undefined;
  }
}
