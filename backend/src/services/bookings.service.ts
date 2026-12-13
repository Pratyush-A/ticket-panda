import { HttpError } from '../common/errors.js';
import type { BookingListRow, BookingRow, BookingsRepo } from '../repositories/bookings.repo.js';

export interface PublicBooking {
  id: number;
  eventId: number;
  tickets: number;
  pricePaise: number;
  totalPaise: number;
  status: 'confirmed' | 'cancelled';
  bookedAt: string;
  cancelledAt: string | null;
}

export interface BookingWithEvent extends PublicBooking {
  canCancel: boolean;
  event: { id: number; code: string; name: string; venue: string; startsAt: string };
}

const toPublic = (b: BookingRow): PublicBooking => ({
  id: b.id,
  eventId: b.event_id,
  tickets: b.tickets,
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
  event: { id: b.event_id, code: b.code, name: b.name, venue: b.venue, startsAt: b.starts_at.toISOString() },
});

export class BookingsService {
  constructor(private readonly bookings: BookingsRepo) {}

  async book(userId: number, eventId: number, tickets: number): Promise<PublicBooking> {
    const result = await this.bookings.book(userId, eventId, tickets);
    switch (result.kind) {
      case 'ok':
        return toPublic(result.booking);
      case 'no_event':
        throw new HttpError(404, 'Event not found');
      case 'started':
        throw new HttpError(409, 'This event has already started');
      case 'not_enough':
        throw new HttpError(
          409,
          result.seatsLeft === 0 ? 'This event is sold out' : `Only ${result.seatsLeft} seat${result.seatsLeft === 1 ? '' : 's'} left`,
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

  async mine(userId: number): Promise<BookingWithEvent[]> {
    return (await this.bookings.listForUser(userId)).map(toListItem);
  }
}
