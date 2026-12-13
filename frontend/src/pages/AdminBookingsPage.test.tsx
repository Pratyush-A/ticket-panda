import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { AdminBooking } from '../api/types';
import { asha, boss, makeEvent, mockFetch, renderApp } from '../test/utils';

const soon = new Date(Date.now() + 10 * 86_400_000).toISOString();
const row = (overrides: Partial<AdminBooking> = {}): AdminBooking => ({
  id: 42,
  eventId: 7,
  status: 'confirmed',
  tickets: 2,
  seats: [],
  pricePaise: 150_000,
  totalPaise: 300_000,
  bookedAt: '2026-12-13T10:30:00.000Z',
  cancelledAt: null,
  section: { id: 21, name: 'Corner A' },
  event: { id: 7, code: 'TP-00007-K3X', name: 'Cup Final', venue: 'City Stadium', city: 'Mumbai', state: 'Maharashtra', startsAt: soon },
  customer: { id: 5, phone: '919876500001' },
  ...overrides,
});

const adminMe = { 'GET /api/auth/me': () => ({ body: { user: boss } }) };
const bookings = (...list: AdminBooking[]) => ({ 'GET /api/bookings': () => ({ body: { bookings: list } }) });

describe('admin bookings', () => {
  it('replaces "My bookings" in the admin menu with "Bookings", because an admin does not book', async () => {
    mockFetch({ ...adminMe, ...bookings() });
    renderApp('/admin/bookings', boss);
    await screen.findByRole('heading', { level: 1, name: 'Bookings for your events' });
    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(within(nav).getByRole('link', { name: 'Bookings' })).toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: 'Admin' })).toBeInTheDocument();
    expect(within(nav).queryByRole('link', { name: 'My bookings' })).not.toBeInTheDocument();
  });

  it('keeps "My bookings" for a customer, with no admin link', async () => {
    mockFetch({ 'GET /api/auth/me': () => ({ body: { user: asha } }), 'GET /api/events/search': () => ({ body: { events: [makeEvent()] } }), 'GET /api/events/filters': () => ({ body: { cities: [], states: [] } }) });
    renderApp('/', asha);
    const nav = await screen.findByRole('navigation', { name: 'Main' });
    expect(within(nav).getByRole('link', { name: 'My bookings' })).toBeInTheDocument();
    expect(within(nav).queryByRole('link', { name: 'Bookings' })).not.toBeInTheDocument();
  });

  it('shows who booked what: customer, event, section, tickets, total, status and reference', async () => {
    mockFetch({ ...adminMe, ...bookings(row()) });
    renderApp('/admin/bookings', boss);
    const item = (await screen.findByText('TP-000042')).closest('li')!;
    expect(item).toHaveTextContent('Cup Final');
    expect(item).toHaveTextContent('TP-00007-K3X');
    expect(item).toHaveTextContent('Mumbai');
    expect(item).toHaveTextContent('Corner A');
    expect(item).toHaveTextContent('2 tickets');
    expect(item).toHaveTextContent('₹3,000');
    expect(item).toHaveTextContent('Confirmed');
    expect(item).toHaveTextContent('+919876500001');
  });

  it('totals only confirmed bookings, and marks cancelled ones', async () => {
    mockFetch({
      ...adminMe,
      ...bookings(row({ id: 3, tickets: 4, totalPaise: 105_000, customer: { id: 6, phone: '919876500002' } }), row({ id: 2, tickets: 5, totalPaise: 9_999_900, status: 'cancelled', cancelledAt: '2026-12-13T11:00:00.000Z' }), row({ id: 1, tickets: 2, totalPaise: 55_000 })),
    });
    renderApp('/admin/bookings', boss);
    await screen.findByText('TP-000003');
    expect(screen.getByText('2 bookings, 6 tickets, ₹1,600')).toBeInTheDocument();
    expect(screen.getByText('TP-000002').closest('li')).toHaveTextContent('Cancelled');
  });

  it('can be narrowed to one event, and the totals follow', async () => {
    mockFetch({
      ...adminMe,
      ...bookings(
        row({ id: 3, tickets: 3, totalPaise: 330_000 }),
        row({ id: 2, tickets: 1, totalPaise: 50_000, eventId: 8, event: { id: 8, code: 'TP-00008-QQQ', name: 'Jazz Evening', venue: 'Blue Room', city: 'Kolkata', state: 'West Bengal', startsAt: soon } }),
      ),
    });
    renderApp('/admin/bookings', boss);
    await screen.findByText('TP-000003');
    await userEvent.selectOptions(screen.getByLabelText('Event'), 'Jazz Evening');
    expect(screen.queryByText('TP-000003')).not.toBeInTheDocument();
    expect(screen.getByText('TP-000002')).toBeInTheDocument();
    expect(screen.getByText('1 booking, 1 ticket, ₹500')).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText('Event'), 'All events');
    expect(screen.getByText('TP-000003')).toBeInTheDocument();
  });

  it('says so when nobody has booked yet', async () => {
    mockFetch({ ...adminMe, ...bookings() });
    renderApp('/admin/bookings', boss);
    expect(await screen.findByText(/No bookings yet/)).toBeInTheDocument();
  });

  it('shows a plain message when the list cannot be loaded', async () => {
    mockFetch({ ...adminMe, 'GET /api/bookings': () => ({ status: 500, body: { error: 'Something went wrong. Please try again.' } }) });
    renderApp('/admin/bookings', boss);
    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong');
  });

  it('is not open to a customer', async () => {
    mockFetch({ 'GET /api/auth/me': () => ({ body: { user: asha } }), 'GET /api/events/search': () => ({ body: { events: [makeEvent()] } }), 'GET /api/events/filters': () => ({ body: { cities: [], states: [] } }) });
    renderApp('/admin/bookings', asha);
    await screen.findByRole('heading', { level: 1, name: 'Upcoming events' });
    expect(screen.queryByRole('heading', { name: 'Bookings for your events' })).not.toBeInTheDocument();
  });
});
