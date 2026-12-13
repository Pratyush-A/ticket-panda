import { HttpError } from '../common/errors.js';
import type { EventChanges, NewEvent, SearchFilters } from '../events/schema.js';
import { maxTicketsPerBooking } from '../pricing.js';
import type { EventRow, EventsRepo, SectionView } from '../repositories/events.repo.js';

export interface PublicEvent {
  id: number;
  code: string;
  name: string;
  category: string;
  startsAt: string;
  venue: { name: string; addressLine1: string; addressLine2: string; addressLine3: string; city: string; state: string; pincode: string };
  thumbnailUrl: string | null;
  /** The cheapest price per ticket anywhere in the event, counting what a group price works out to for each ticket. */
  fromPaise: number;
  /** Seats left across all sections. */
  seatsAvailable: number;
  sections: (SectionView & { maxPerBooking: number | null })[];
}

const cheapest = (sections: SectionView[]): number => {
  const prices = sections.flatMap((s) => [s.pricePaise, ...s.groupPrices.map((g) => Math.ceil(g.totalPaise / g.tickets))]);
  return prices.length ? Math.min(...prices) : 0;
};

export const toPublicEvent = (e: EventRow): PublicEvent => ({
  id: e.id,
  code: e.code,
  name: e.name,
  category: e.category,
  startsAt: e.starts_at.toISOString(),
  venue: { name: e.venue, addressLine1: e.address_line1, addressLine2: e.address_line2, addressLine3: e.address_line3, city: e.city, state: e.state, pincode: e.pincode },
  // The number in the address changes whenever the picture does, so browsers never show an old one.
  thumbnailUrl: e.thumbnail_updated_at ? `/api/events/${e.id}/thumbnail?v=${e.thumbnail_updated_at.getTime()}` : null,
  fromPaise: cheapest(e.sections),
  seatsAvailable: e.sections.reduce((sum, s) => sum + s.seatsAvailable, 0),
  // The largest group size is also the most tickets one booking can hold; larger orders are made as a second booking.
  sections: e.sections.map((s) => ({ ...s, maxPerBooking: maxTicketsPerBooking(s.groupPrices) })),
});

const notFound = () => new HttpError(404, 'Event not found');

export class EventsService {
  constructor(private readonly events: EventsRepo) {}

  async create(input: NewEvent): Promise<PublicEvent> {
    return toPublicEvent(await this.events.create(input));
  }

  async search(filters: SearchFilters): Promise<PublicEvent[]> {
    return (await this.events.search(filters)).map(toPublicEvent);
  }

  filterOptions() {
    return this.events.filterOptions();
  }

  async update(id: number, changes: EventChanges): Promise<PublicEvent> {
    const result = await this.events.update(id, changes);
    if (result === 'no_event') throw notFound();
    if (result === 'no_section') throw new HttpError(404, 'Ticket section not found');
    return toPublicEvent(result);
  }

  async delete(id: number): Promise<void> {
    const result = await this.events.delete(id);
    if (result === 'has_bookings') throw new HttpError(409, 'This event has bookings, so it cannot be deleted');
    if (!result) throw notFound();
  }

  async addSeats(eventId: number, sectionId: number, seats: number): Promise<PublicEvent> {
    const updated = await this.events.addSeats(eventId, sectionId, seats);
    if (!updated) throw notFound();
    return toPublicEvent(updated);
  }

  thumbnail(id: number) {
    return this.events.thumbnail(id);
  }
}
