import { createApiClient } from './client';

export const TOKEN_KEY = 'ticketpanda.token';
/** Fired when the server says our token is no longer valid, so the app can send the person to login. */
export const SESSION_EXPIRED = 'ticketpanda:session-expired';

/** Where the API lives. Empty means the same address as the website. */
export const API_URL: string = import.meta.env.VITE_API_URL ?? '';

export const api = createApiClient({
  baseUrl: API_URL,
  getToken: () => localStorage.getItem(TOKEN_KEY),
  onUnauthorized: () => window.dispatchEvent(new Event(SESSION_EXPIRED)),
});
