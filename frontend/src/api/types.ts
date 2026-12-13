export type Role = 'USER' | 'ADMIN';

export interface User {
  id: number;
  name: string;
  /** Customers have a phone number, staff have an email. */
  email: string | null;
  phone: string | null;
  role: Role;
}

export interface EventItem {
  id: number;
  code: string;
  name: string;
  venue: string;
  category: string;
  startsAt: string;
  pricePaise: number;
  seatsAvailable: number;
}

export interface Booking {
  id: number;
  eventId: number;
  tickets: number;
  pricePaise: number;
  totalPaise: number;
  status: 'confirmed' | 'cancelled';
  bookedAt: string;
  cancelledAt: string | null;
}

export interface BookingWithEvent extends Booking {
  /** The server decides this, so the screen never guesses from its own clock. */
  canCancel: boolean;
  event: { id: number; code: string; name: string; venue: string; startsAt: string };
}

export interface SearchFilters {
  name?: string;
  venue?: string;
  category?: string;
  from?: string;
  to?: string;
  minPrice?: number | string;
  maxPrice?: number | string;
}
