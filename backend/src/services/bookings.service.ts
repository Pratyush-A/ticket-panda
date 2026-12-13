import { HttpError } from '../common/errors.js';
import type { AdminBookingRow, BookingListRow, BookingRow, BookingsRepo, BookResult } from '../repositories/bookings.repo.js';

export interface PublicBooking {
  id: number;
  eventId: number;
  section: { id: number; name?: string };
  tickets: number;
  /** The seats of a movie booking; empty for other events. */
  seats: string[];
  pricePaise: number;
  totalPaise: number;
  status: 'confirmed' | 'cancelled';
  bookedAt: string;
  cancelledAt: string | null;
}

export interface BookingWithEvent extends PublicBooking {
  canCancel: boolean;
  section: { id: number; name: string };
  event: { id: number; code: string; name: string; venue: string; city: string; state: string; startsAt: string };
}

const toPublic = (b: BookingRow): PublicBooking => ({
  id: b.id,
  eventId: b.event_id,
  section: { id: b.section_id },
  tickets: b.tickets,
  seats: b.seats,
  pricePaise: b.price_paise,
  totalPaise: Number(b.total_paise),
  status: b.status,
  bookedAt: b.booked_at.toISOString(),
  cancelledAt: b.cancelled_at?.toISOString() ?? null,
});

const toListItem = (b: BookingListRow): BookingWithEvent => ({
  ...toPublic(b),
  // The server decides, so the screen never guesses from its own clock.
  canCancel: b.can_cancel,
  section: { id: b.section_id, name: b.section_name },
  event: { id: b.event_id, code: b.code, name: b.name, venue: b.venue, city: b.city, state: b.state, startsAt: b.starts_at.toISOString() },
});

/** A booking as the admin sees it: with the customer's phone number and the event it belongs to. */
export interface AdminBooking extends PublicBooking {
  section: { id: number; name: string };
  event: { id: number; code: string; name: string; venue: string; city: string; state: string; startsAt: string };
  customer: { id: number; phone: string | null };
}

const toAdminItem = (b: AdminBookingRow): AdminBooking => ({
  ...toPublic(b),
  section: { id: b.section_id, name: b.section_name },
  event: { id: b.event_id, code: b.code, name: b.name, venue: b.venue, city: b.city, state: b.state, startsAt: b.starts_at.toISOString() },
  customer: { id: b.user_id, phone: b.phone },
});

export class BookingsService {
  constructor(private readonly bookings: BookingsRepo) {}

  /**
   * A booking request. With a section it is one booking line. A movie request with only seats makes one line per layer
   * the seats are in, all or nothing.
   */
  async book(userId: number, eventId: number, sectionId: number | undefined, tickets: number | undefined, seats?: string[]): Promise<PublicBooking[]> {
    if (sectionId === undefined) {
      const result = await this.bookings.bookSeats(userId, eventId, seats ?? []);
      if (result.kind !== 'ok') return this.refuse(result);
      return result.bookings.map((b) => ({ ...toPublic(b.booking), section: { id: b.booking.section_id, name: b.sectionName } }));
    }
    const result = await this.bookings.book(userId, eventId, sectionId, tickets!, seats);
    if (result.kind !== 'ok') return this.refuse(result);
    return [{ ...toPublic(result.booking), section: { id: result.booking.section_id, name: result.sectionName } }];
  }

  private refuse(result: Exclude<BookResult, { kind: 'ok' }>): never {
    switch (result.kind) {
      case 'no_event':
        throw new HttpError(404, 'Event not found');
      case 'no_section':
        throw new HttpError(404, 'Ticket section not found');
      case 'over_limit':
        throw new HttpError(409, `You can book at most ${result.max} tickets of ${result.sectionName} at a time. Please make a second booking for more tickets.`);
      case 'started':
        throw new HttpError(409, 'This event has already started');
      case 'bad_seats':
        throw new HttpError(400, result.message);
      case 'seat_taken':
        throw new HttpError(409, `${result.seats.length === 1 ? 'Seat' : 'Seats'} ${result.seats.join(', ')} ${result.seats.length === 1 ? 'was' : 'were'} just taken. Please choose other seats.`);
      case 'not_enough':
        throw new HttpError(
          409,
          result.seatsLeft === 0 ? 'This section is sold out' : `Only ${result.seatsLeft} seat${result.seatsLeft === 1 ? '' : 's'} left`,
        );
    }
  }

  async cancel(userId: number, bookingId: number): Promise<PublicBooking> {
    const result = await this.bookings.cancel(userId, bookingId);
    switch (result.kind) {
      case 'ok':
        return toPublic(result.booking);
      case 'not_found':
        throw new HttpError(404, 'Booking not found');
      case 'already_cancelled':
        throw new HttpError(409, 'This booking was already cancelled');
      case 'started':
        throw new HttpError(409, 'This event has started, so the booking can no longer be cancelled');
    }
  }

  async all(): Promise<AdminBooking[]> {
    return (await this.bookings.listAll()).map(toAdminItem);
  }

  async mine(userId: number): Promise<BookingWithEvent[]> {
    return (await this.bookings.listForUser(userId)).map(toListItem);
  }
}
