import { api } from './index';
import type { Booking, BookingWithEvent, EventItem, SearchFilters, User } from './types';

interface AuthResponse {
  token: string;
  user: User;
}

export const login = (email: string, password: string) => api.request<AuthResponse>('POST', '/api/auth/login', { email, password });
export const register = (name: string, email: string, password: string) =>
  api.request<AuthResponse>('POST', '/api/auth/register', { name, email, password });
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

export const bookTickets = (eventId: number, tickets: number) =>
  api.request<{ booking: Booking }>('POST', `/api/events/${eventId}/book`, { tickets });
export const myBookings = () => api.request<{ bookings: BookingWithEvent[] }>('GET', '/api/bookings/me');
export const cancelBooking = (bookingId: number) => api.request<{ booking: Booking }>('POST', `/api/bookings/${bookingId}/cancel`);

export interface EventInput {
  code: string;
  name: string;
  venue: string;
  category: string;
  startsAt: string;
  pricePaise: number;
  seatsAvailable: number;
}
export const createEvent = (input: EventInput) => api.request<{ event: EventItem }>('POST', '/api/events', input);
export const updateEvent = (id: number, input: Partial<Omit<EventInput, 'seatsAvailable'>>) =>
  api.request<{ event: EventItem }>('PUT', `/api/events/${id}`, input);
export const deleteEvent = (id: number) => api.request<void>('DELETE', `/api/events/${id}`);
export const addSeats = (id: number, seats: number) => api.request<{ event: EventItem }>('POST', `/api/events/${id}/add-seats`, { seats });
