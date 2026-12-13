export type Role = 'USER' | 'ADMIN';

export interface User {
  id: number;
  name: string;
  /** Customers have a phone number, staff have an email. */
  email: string | null;
  phone: string | null;
  role: Role;
}

export interface Venue {
  name: string;
  addressLine1: string;
  addressLine2: string;
  addressLine3: string;
  city: string;
  state: string;
  pincode: string;
}

/** A group price: this many tickets bought together cost this much in total. */
export interface GroupPrice {
  tickets: number;
  totalPaise: number;
}

/** A part of the venue sold on its own terms, such as Corner A: its own seats, price and group prices. */
export interface Section {
  id: number;
  name: string;
  seatsAvailable: number;
  pricePaise: number;
  groupPrices: GroupPrice[];
  /** The most tickets one booking can hold (the largest group size), or null when there is no limit. */
  maxPerBooking: number | null;
}

export interface EventItem {
  id: number;
  /** Made by the server; never typed. */
  code: string;
  name: string;
  category: string;
  /** The screen a movie runs on (1 to 3); null for other events. */
  screen: number | null;
  /** A movie's YouTube trailer address, or null. */
  trailerUrl: string | null;
  startsAt: string;
  venue: Venue;
  /** A path on the API, or null when the admin added no picture. */
  thumbnailUrl: string | null;
  /** The cheapest price per ticket anywhere in the event, counting what a group price works out to for each ticket. */
  fromPaise: number;
  /** Seats left across all sections. */
  seatsAvailable: number;
  sections: Section[];
}

export interface Booking {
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

/** A booking as the admin sees it, with who made it. */
export interface AdminBooking extends Booking {
  section: { id: number; name: string };
  event: { id: number; code: string; name: string; venue: string; city: string; state: string; startsAt: string };
  customer: { id: number; phone: string | null };
}

export interface BookingWithEvent extends Booking {
  /** The server decides this, so the screen never guesses from its own clock. */
  canCancel: boolean;
  section: { id: number; name: string };
  event: { id: number; code: string; name: string; venue: string; city: string; state: string; startsAt: string };
}

export interface SearchFilters {
  name?: string;
  venue?: string;
  city?: string;
  state?: string;
  category?: string;
  from?: string;
  to?: string;
  minPrice?: number | string;
  maxPrice?: number | string;
}

/** A movie's three layers and the seats already taken. */
export interface SeatMap {
  screen: number;
  layers: { sectionId: number; name: string }[];
  taken: string[];
}
