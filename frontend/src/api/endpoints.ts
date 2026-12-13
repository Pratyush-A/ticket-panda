import { api, API_URL } from './index';
import type { AdminBooking, Booking, BookingWithEvent, EventItem, GroupPrice, SearchFilters, SeatMap, User, Venue } from './types';

interface AuthResponse {
  token: string;
  user: User;
}

/** Password login, for staff only. */
export const login = (email: string, password: string) => api.request<AuthResponse>('POST', '/api/auth/login', { email, password });
export type Purpose = 'signup' | 'login';
/** Asks for a one-time code on WhatsApp. For a login with a number that has no account, a code is still sent and newAccount is true. */
export const requestCode = (purpose: Purpose, phone: string, name?: string) =>
  api.request<{ sent: true; expiresInSeconds: number; resendAfterSeconds: number; newAccount: boolean }>('POST', '/api/auth/otp/request', name === undefined ? { purpose, phone } : { purpose, phone, name });
/** The name is only sent when a login turns out to be a new number. */
export const verifyCode = (purpose: Purpose, phone: string, code: string, name?: string) =>
  api.request<AuthResponse>('POST', '/api/auth/otp/verify', name === undefined ? { purpose, phone, code } : { purpose, phone, code, name });
export const me = () => api.request<{ user: User }>('GET', '/api/auth/me');

/** Only filters that have a value are sent, so an empty box never narrows the search. */
export function searchEvents(filters: SearchFilters) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== null && String(value).trim() !== '') params.set(key, String(value));
  }
  const query = params.toString();
  return api.request<{ events: EventItem[] }>('GET', `/api/events/search${query ? `?${query}` : ''}`);
}

/** The cities and states that have upcoming events, for the filter lists. */
export const filterOptions = () => api.request<{ cities: string[]; states: string[] }>('GET', '/api/events/filters');

/** The full address of a thumbnail, or undefined when the event has none. */
export const thumbnailSrc = (event: Pick<EventItem, 'thumbnailUrl'>): string | undefined => (event.thumbnailUrl ? `${API_URL}${event.thumbnailUrl}` : undefined);

export const bookTickets = (eventId: number, sectionId: number, tickets: number, seats?: string[]) =>
  api.request<{ booking: Booking }>('POST', `/api/events/${eventId}/book`, seats ? { sectionId, tickets, seats } : { sectionId, tickets });
/** A movie booking: the exact seats, from any layers. The server makes one booking line per layer, all or nothing. */
export const bookSeats = (eventId: number, seats: string[]) => api.request<{ booking: Booking; bookings: Booking[] }>('POST', `/api/events/${eventId}/book`, { seats });
/** A movie's layers and taken seats. */
export const getSeatMap = (eventId: number) => api.request<{ seatMap: SeatMap }>('GET', `/api/events/${eventId}/seats`);
/** Admin only: every customer's bookings. */
export const adminBookings = () => api.request<{ bookings: AdminBooking[] }>('GET', '/api/bookings');
export const myBookings = () => api.request<{ bookings: BookingWithEvent[] }>('GET', '/api/bookings/me');
export const cancelBooking = (bookingId: number) => api.request<{ booking: Booking }>('POST', `/api/bookings/${bookingId}/cancel`);

export interface NewSection {
  name: string;
  seats: number;
  pricePaise: number;
  groupPrices: GroupPrice[];
}
export interface NewEvent {
  name: string;
  category: string;
  /** Movies only: the screen, 1 to 3. */
  screen?: number;
  trailerUrl?: string;
  startsAt: string;
  venue: Venue;
  sections: NewSection[];
  thumbnail?: string;
}
export interface EventChanges {
  name?: string;
  category?: string;
  screen?: number;
  /** A YouTube address, or null to remove the trailer. */
  trailerUrl?: string | null;
  startsAt?: string;
  venue?: Venue;
  sections?: { id: number; pricePaise: number; groupPrices: GroupPrice[] }[];
  /** A data address to replace the picture, or null to remove it. */
  thumbnail?: string | null;
}
export const createEvent = (input: NewEvent) => api.request<{ event: EventItem }>('POST', '/api/events', input);
export const updateEvent = (id: number, input: EventChanges) => api.request<{ event: EventItem }>('PUT', `/api/events/${id}`, input);
export const deleteEvent = (id: number) => api.request<void>('DELETE', `/api/events/${id}`);
export const addSeats = (id: number, sectionId: number, seats: number) => api.request<{ event: EventItem }>('POST', `/api/events/${id}/add-seats`, { sectionId, seats });
