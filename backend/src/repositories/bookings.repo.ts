import type { PoolClient } from 'pg';
import { cheapestTotal } from '../pricing.js';
import { layerOfSeat } from '../halls.js';
import type { Db } from '../db/pool.js';

export interface BookingRow {
  id: number;
  user_id: number;
  event_id: number;
  section_id: number;
  tickets: number;
  price_paise: number;
  total_paise: string; // bigint comes back from pg as a string
  status: 'confirmed' | 'cancelled';
  booked_at: Date;
  cancelled_at: Date | null;
  /** The seats of a movie booking, in order; empty for other events. */
  seats: string[];
}

const SEATS_OF = `COALESCE((SELECT array_agg(bs.seat ORDER BY substr(bs.seat, 1, 1), substr(bs.seat, 2)::int) FROM booked_seats bs WHERE bs.booking_id = b.id), '{}')`;

export interface BookingListRow extends BookingRow {
  code: string;
  name: string;
  venue: string;
  city: string;
  state: string;
  section_name: string;
  starts_at: Date;
  can_cancel: boolean;
}

export interface AdminBookingRow extends BookingRow {
  code: string;
  name: string;
  venue: string;
  city: string;
  state: string;
  starts_at: Date;
  section_name: string;
  phone: string | null;
}

export type BookResult =
  | { kind: 'ok'; booking: BookingRow; sectionName: string }
  | { kind: 'no_event' }
  | { kind: 'no_section' }
  | { kind: 'over_limit'; max: number; sectionName: string }
  | { kind: 'started' }
  | { kind: 'not_enough'; seatsLeft: number }
  | { kind: 'bad_seats'; message: string }
  | { kind: 'seat_taken'; seats: string[] };

export type ManyResult = { kind: 'ok'; bookings: { booking: BookingRow; sectionName: string }[] } | Exclude<BookResult, { kind: 'ok' }>;

export type CancelResult =
  | { kind: 'ok'; booking: BookingRow }
  | { kind: 'not_found' }
  | { kind: 'already_cancelled' }
  | { kind: 'started' };

/**
 * Every multi-step change runs in one transaction, so a failure halfway leaves nothing changed.
 * The WHERE clauses do the checking, so two requests at once cannot both pass the same check.
 */
export class BookingsRepo {
  constructor(private readonly db: Db) {}

  /** One layer or section. A movie's seats must be in that layer. */
  async book(userId: number, eventId: number, sectionId: number, tickets: number, seats?: string[]): Promise<BookResult> {
    const many = await this.bookMany(userId, eventId, [{ sectionId, tickets, seats }]);
    if (many.kind !== 'ok') return many;
    return { kind: 'ok', booking: many.bookings[0]!.booking, sectionName: many.bookings[0]!.sectionName };
  }

  /** Movie seats from any layers: one booking line per layer, all in one transaction. */
  async bookSeats(userId: number, eventId: number, seats: string[]): Promise<ManyResult> {
    const event = await this.db.query<{ category: string }>('SELECT category FROM events WHERE id = $1', [eventId]);
    if (!event.rowCount) return { kind: 'no_event' };
    if (event.rows[0]!.category !== 'movie') return { kind: 'bad_seats', message: 'Seats can only be chosen for a movie' };
    if (new Set(seats).size !== seats.length) return { kind: 'bad_seats', message: 'Each seat can only be chosen once' };
    const sections = await this.db.query<{ id: number; position: number }>('SELECT id, position FROM event_sections WHERE event_id = $1', [eventId]);
    const byLayer = new Map<number, string[]>();
    for (const seat of seats) {
      const layer = layerOfSeat(seat);
      if (layer === null) return { kind: 'bad_seats', message: `${seat} is not a seat in this hall` };
      byLayer.set(layer, [...(byLayer.get(layer) ?? []), seat]);
    }
    const parts: { sectionId: number; tickets: number; seats: string[] }[] = [];
    for (const [layer, list] of [...byLayer].sort((a, b) => a[0] - b[0])) {
      const section = sections.rows.find((s) => s.position === layer);
      if (!section) return { kind: 'no_section' };
      parts.push({ sectionId: section.id, tickets: list.length, seats: list });
    }
    return this.bookMany(userId, eventId, parts);
  }

  private async bookMany(userId: number, eventId: number, parts: { sectionId: number; tickets: number; seats?: string[] }[]): Promise<ManyResult> {
    const client = await this.db.connect();
    try {
      await client.query('BEGIN');
      const done: { booking: BookingRow; sectionName: string }[] = [];
      for (const part of parts) {
        const r = await this.bookOne(client, userId, eventId, part.sectionId, part.tickets, part.seats);
        if (r.kind !== 'ok') {
          await client.query('ROLLBACK');
          if (r.kind === 'seat_taken') {
            // Report which of the chosen seats are really taken, now that this transaction is out of the way.
            const all = parts.flatMap((p) => p.seats ?? []);
            const now = await this.db.query<{ seat: string }>('SELECT seat FROM booked_seats WHERE event_id = $1 AND released_at IS NULL AND seat = ANY($2)', [eventId, all]);
            return { kind: 'seat_taken', seats: now.rows.map((x) => x.seat).sort(bySeat) };
          }
          return r;
        }
        done.push({ booking: r.booking, sectionName: r.sectionName });
      }
      await client.query('COMMIT');
      return { kind: 'ok', bookings: done };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  /** The booking steps for one section inside an open transaction. The caller commits or rolls back. */
  private async bookOne(client: PoolClient, userId: number, eventId: number, sectionId: number, tickets: number, seats?: string[]): Promise<BookResult> {
    // A booking cannot hold more tickets than the section's largest group size; the customer books again for more.
    const limit = await client.query<{ max: number | null; name: string; layer: number; category: string }>(
      `SELECT (SELECT max(t.tickets) FROM section_price_tiers t WHERE t.section_id = s.id) AS max, s.name, s.position AS layer,
              (SELECT category FROM events WHERE id = s.event_id) AS category
       FROM event_sections s WHERE s.id = $2 AND s.event_id = $1`,
      [eventId, sectionId],
    );
    const known = limit.rows[0];
    if (known) {
      const problem = seatProblem(known.category === 'movie', known.layer, known.name, tickets, seats);
      if (problem) return { kind: 'bad_seats', message: problem };
    }
    const cap = known?.max ?? null;
    if (cap !== null && tickets > cap) return { kind: 'over_limit', max: cap, sectionName: known!.name };
    // One conditional UPDATE takes the seats only if the section belongs to this upcoming event and enough are left.
    // Concurrent bookers queue on the row lock; each re-checks the seats after the one before.
    const taken = await client.query<{ id: number; single: number; section_name: string }>(
      `UPDATE event_sections s SET seats_available = s.seats_available - $3
       FROM events e
       WHERE s.id = $2 AND s.event_id = $1 AND e.id = s.event_id AND e.starts_at > now() AND s.seats_available >= $3
       RETURNING s.id, s.price_paise AS single, s.name AS section_name`,
      [eventId, sectionId, tickets],
    );
    if (!taken.rowCount) {
      const why = await client.query<{ started: boolean; section_id: number | null; seats_available: number | null }>(
        `SELECT e.starts_at <= now() AS started, s.id AS section_id, s.seats_available
         FROM events e LEFT JOIN event_sections s ON s.id = $2 AND s.event_id = e.id WHERE e.id = $1`,
        [eventId, sectionId],
      );
      const row = why.rows[0];
      if (!row) return { kind: 'no_event' };
      if (row.section_id === null) return { kind: 'no_section' };
      if (row.started) return { kind: 'started' };
      return { kind: 'not_enough', seatsLeft: row.seats_available ?? 0 };
    }
    // The total is the cheapest mix of group prices and single tickets. price_paise keeps the single-ticket
    // price at the time of booking; total_paise is what was charged.
    const single = taken.rows[0]!.single;
    const tiers = await client.query<{ tickets: number; total_paise: number }>('SELECT tickets, total_paise FROM section_price_tiers WHERE section_id = $1', [sectionId]);
    const total = cheapestTotal(tickets, single, tiers.rows.map((t) => ({ tickets: t.tickets, totalPaise: t.total_paise })));
    const inserted = await client.query<Omit<BookingRow, 'seats'>>(
      `INSERT INTO bookings (user_id, event_id, section_id, tickets, price_paise, total_paise)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [userId, eventId, sectionId, tickets, single, total],
    );
    const booking = inserted.rows[0]!;
    const chosen = known?.category === 'movie' ? [...seats!].sort(bySeat) : [];
    if (chosen.length) {
      try {
        // The unique index on live seats is what stops two customers taking the same seat at the same moment.
        await client.query('INSERT INTO booked_seats (booking_id, event_id, seat) SELECT $1, $2, unnest($3::text[])', [booking.id, eventId, chosen]);
      } catch (err) {
        if ((err as { code?: string }).code !== '23505') throw err;
        return { kind: 'seat_taken', seats: chosen };
      }
    }
    return { kind: 'ok', booking: { ...booking, seats: chosen }, sectionName: taken.rows[0]!.section_name };
  }

  async cancel(userId: number, bookingId: number): Promise<CancelResult> {
    const client = await this.db.connect();
    try {
      await client.query('BEGIN');
      // Flips only a still-confirmed booking of this user for an event that has not started.
      // A second simultaneous cancel waits for the first, then matches zero rows.
      const flipped = await client.query<BookingRow>(
        `UPDATE bookings b SET status = 'cancelled', cancelled_at = now()
         FROM events e
         WHERE b.id = $1 AND b.user_id = $2 AND b.status = 'confirmed'
           AND e.id = b.event_id AND e.starts_at > now()
         RETURNING b.*, ${SEATS_OF} AS seats`,
        [bookingId, userId],
      );
      if (flipped.rowCount) {
        const booking = flipped.rows[0]!;
        await client.query('UPDATE event_sections SET seats_available = seats_available + $2 WHERE id = $1', [booking.section_id, booking.tickets]);
        await client.query('UPDATE booked_seats SET released_at = now() WHERE booking_id = $1 AND released_at IS NULL', [bookingId]);
        await client.query('COMMIT');
        return { kind: 'ok', booking };
      }
      const why = await client.query<{ status: string; started: boolean }>(
        `SELECT b.status, e.starts_at <= now() AS started
         FROM bookings b JOIN events e ON e.id = b.event_id
         WHERE b.id = $1 AND b.user_id = $2`,
        [bookingId, userId],
      );
      await client.query('ROLLBACK');
      const row = why.rows[0];
      // Someone else's booking looks exactly like a booking that does not exist.
      if (!row) return { kind: 'not_found' };
      if (row.status === 'cancelled') return { kind: 'already_cancelled' };
      return { kind: 'started' };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  /** Every booking of every customer, newest first, for the admin. */
  async listAll(): Promise<AdminBookingRow[]> {
    const { rows } = await this.db.query<AdminBookingRow>(
      `SELECT b.*, ${SEATS_OF} AS seats, e.code, e.name, e.venue, e.city, e.state, e.starts_at, s.name AS section_name, u.phone
       FROM bookings b
       JOIN events e ON e.id = b.event_id
       JOIN event_sections s ON s.id = b.section_id
       JOIN users u ON u.id = b.user_id
       ORDER BY b.booked_at DESC, b.id DESC`,
    );
    return rows;
  }

  async listForUser(userId: number): Promise<BookingListRow[]> {
    const { rows } = await this.db.query<BookingListRow>(
      `SELECT b.*, ${SEATS_OF} AS seats, e.code, e.name, e.venue, e.city, e.state, e.starts_at, s.name AS section_name,
              (b.status = 'confirmed' AND e.starts_at > now()) AS can_cancel
       FROM bookings b JOIN events e ON e.id = b.event_id JOIN event_sections s ON s.id = b.section_id
       WHERE b.user_id = $1 ORDER BY b.booked_at DESC, b.id DESC`,
      [userId],
    );
    return rows;
  }
}

const bySeat = (a: string, b: string) => a.charCodeAt(0) - b.charCodeAt(0) || Number(a.slice(1)) - Number(b.slice(1));

/** What is wrong with the chosen seats, or null when they are fine for this kind of event and layer. */
function seatProblem(isMovie: boolean, layer: number, layerName: string, tickets: number, seats: string[] | undefined): string | null {
  if (!isMovie) return seats?.length ? 'Seats can only be chosen for a movie' : null;
  if (!seats || seats.length !== tickets) return `Choose exactly ${tickets} seat${tickets === 1 ? '' : 's'}, one for each ticket`;
  if (new Set(seats).size !== seats.length) return 'Each seat can only be chosen once';
  const outside = seats.filter((seat) => layerOfSeat(seat) !== layer);
  return outside.length ? `Seat${outside.length === 1 ? '' : 's'} ${outside.join(', ')} ${outside.length === 1 ? 'is' : 'are'} not in ${layerName}` : null;
}
