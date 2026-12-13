import { HttpError } from '../common/errors.js';
import type { EventChanges, EventRow, EventsRepo, NewEvent, SearchFilters } from '../repositories/events.repo.js';

export interface PublicEvent {
  id: number;
  code: string;
  name: string;
  venue: string;
  category: string;
  startsAt: string;
  pricePaise: number;
  seatsAvailable: number;
}

export const toPublicEvent = (e: EventRow): PublicEvent => ({
  id: e.id,
  code: e.code,
  name: e.name,
  venue: e.venue,
  category: e.category,
  startsAt: e.starts_at.toISOString(),
  pricePaise: e.price_paise,
  seatsAvailable: e.seats_available,
});

const duplicateCode = () => new HttpError(409, 'An event with this code already exists', { code: 'This code is already used' });
const notFound = () => new HttpError(404, 'Event not found');

export class EventsService {
  constructor(private readonly events: EventsRepo) {}

  async create(input: NewEvent): Promise<PublicEvent> {
    const created = await this.events.create(input);
    if (!created) throw duplicateCode();
    return toPublicEvent(created);
  }

  async search(filters: SearchFilters): Promise<PublicEvent[]> {
    return (await this.events.search(filters)).map(toPublicEvent);
  }

  async update(id: number, changes: EventChanges): Promise<PublicEvent> {
    const result = await this.events.update(id, changes);
    if (result === 'duplicate') throw duplicateCode();
    if (!result) throw notFound();
    return toPublicEvent(result);
  }

  async delete(id: number): Promise<void> {
    const result = await this.events.delete(id);
    if (result === 'has_bookings') throw new HttpError(409, 'This event has bookings, so it cannot be deleted');
    if (!result) throw notFound();
  }

  async addSeats(id: number, seats: number): Promise<PublicEvent> {
    const updated = await this.events.addSeats(id, seats);
    if (!updated) throw notFound();
    return toPublicEvent(updated);
  }
}
