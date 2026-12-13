import type { Db } from '../db/pool.js';

export interface BookingRow {
  id: number;
  user_id: number;
  event_id: number;
  tickets: number;
  price_paise: number;
  total_paise: string; // bigint comes back from pg as a string
  status: 'confirmed' | 'cancelled';
  booked_at: Date;
  cancelled_at: Date | null;
}

export interface BookingListRow extends BookingRow {
  code: string;
  name: string;
  venue: string;
  starts_at: Date;
  can_cancel: boolean;
}

export type BookResult =
  | { kind: 'ok'; booking: BookingRow }
  | { kind: 'no_event' }
  | { kind: 'started' }
  | { kind: 'not_enough'; seatsLeft: number };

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

  async book(userId: number, eventId: number, tickets: number): Promise<BookResult> {
    const client = await this.db.connect();
    try {
      await client.query('BEGIN');
      // One conditional UPDATE takes the seats only if the event is upcoming and enough are left.
      // Concurrent bookers queue on the row lock; each re-checks seats_available after the one before.
      const taken = await client.query<{ price_paise: number }>(
        `UPDATE events SET seats_available = seats_available - $2
         WHERE id = $1 AND starts_at > now() AND seats_available >= $2
         RETURNING price_paise`,
        [eventId, tickets],
      );
      if (!taken.rowCount) {
        const why = await client.query<{ started: boolean; seats_available: number }>(
          'SELECT starts_at <= now() AS started, seats_available FROM events WHERE id = $1',
          [eventId],
        );
        await client.query('ROLLBACK');
        const row = why.rows[0];
        if (!row) return { kind: 'no_event' };
        if (row.started) return { kind: 'started' };
        return { kind: 'not_enough', seatsLeft: row.seats_available };
      }
      const price = taken.rows[0]!.price_paise;
      const inserted = await client.query<BookingRow>(
        `INSERT INTO bookings (user_id, event_id, tickets, price_paise, total_paise)
         VALUES ($1, $2, $3, $4, $5) RETURNING *`,
        [userId, eventId, tickets, price, price * tickets],
      );
      await client.query('COMMIT');
      return { kind: 'ok', booking: inserted.rows[0]! };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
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
         RETURNING b.*`,
        [bookingId, userId],
      );
      if (flipped.rowCount) {
        const booking = flipped.rows[0]!;
        await client.query('UPDATE events SET seats_available = seats_available + $2 WHERE id = $1', [booking.event_id, booking.tickets]);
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

  async listForUser(userId: number): Promise<BookingListRow[]> {
    const { rows } = await this.db.query<BookingListRow>(
      `SELECT b.*, e.code, e.name, e.venue, e.starts_at,
              (b.status = 'confirmed' AND e.starts_at > now()) AS can_cancel
       FROM bookings b JOIN events e ON e.id = b.event_id
       WHERE b.user_id = $1 ORDER BY b.booked_at DESC, b.id DESC`,
      [userId],
    );
    return rows;
  }
}
