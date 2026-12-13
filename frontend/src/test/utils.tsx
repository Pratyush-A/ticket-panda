import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import App from '../App';

type Handler = (body: any) => { status?: number; body?: unknown };

/** Fakes the network. Routes look like "POST /api/auth/login"; anything else answers 404. */
export function mockFetch(routes: Record<string, Handler>) {
  const fn = vi.fn(async (url: string, init?: RequestInit) => {
    const path = String(url).replace(/^https?:\/\/[^/]+/, '').split('?')[0];
    const handler = routes[`${init?.method ?? 'GET'} ${path}`];
    if (!handler) return new Response(JSON.stringify({ error: `no mock for ${init?.method ?? 'GET'} ${path}` }), { status: 404 });
    const result = handler(init?.body ? JSON.parse(String(init.body)) : undefined);
    const status = result.status ?? 200;
    return new Response(status === 204 ? null : JSON.stringify(result.body ?? {}), { status, headers: { 'Content-Type': 'application/json' } });
  });
  vi.stubGlobal('fetch', fn);
  return fn;
}

export const asha = { id: 1, name: 'Asha Rao', email: null as string | null, phone: '919876543210' as string | null, role: 'USER' as const };
export const boss = { id: 2, name: 'Boss', email: 'boss@example.com' as string | null, phone: null as string | null, role: 'ADMIN' as const };

export const TOKEN_KEY = 'ticketpanda.token';

/** Starts the whole app at an address, optionally already logged in. */
export function renderApp(route = '/', loggedInAs?: typeof asha | typeof boss) {
  if (loggedInAs) localStorage.setItem(TOKEN_KEY, 'stored-token');
  return render(
    <MemoryRouter initialEntries={[route]}>
      <App />
    </MemoryRouter>,
  );
}

export const makeEvent = (overrides: Partial<import('../api/types').EventItem> = {}): import('../api/types').EventItem => ({
  id: 1,
  code: 'ROCK-001',
  name: 'Rock Night',
  venue: 'City Arena',
  category: 'concert',
  startsAt: new Date(Date.now() + 10 * 86_400_000).toISOString(),
  pricePaise: 50_000,
  seatsAvailable: 100,
  ...overrides,
});

export const makeBooking = (overrides: Partial<import('../api/types').BookingWithEvent> = {}): import('../api/types').BookingWithEvent => ({
  id: 42,
  eventId: 1,
  tickets: 2,
  pricePaise: 50_000,
  totalPaise: 100_000,
  status: 'confirmed',
  bookedAt: new Date().toISOString(),
  cancelledAt: null,
  canCancel: true,
  event: { id: 1, code: 'ROCK-001', name: 'Rock Night', venue: 'City Arena', startsAt: new Date(Date.now() + 10 * 86_400_000).toISOString() },
  ...overrides,
});
