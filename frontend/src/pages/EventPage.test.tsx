import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { asha, makeEvent, mockFetch, renderApp } from '../test/utils';

const me = { 'GET /api/auth/me': () => ({ body: { user: asha } }) };
const listOf = (...events: ReturnType<typeof makeEvent>[]) => ({ 'GET /api/events/search': () => ({ body: { events } }) });

describe('event page', () => {
  it('shows the event and starts at one ticket with the matching total', async () => {
    mockFetch({ ...me, ...listOf(makeEvent({ id: 3, name: 'Rock Night', pricePaise: 50_000 })) });
    renderApp('/events/3', asha);
    expect(await screen.findByRole('heading', { level: 1, name: 'Rock Night' })).toBeInTheDocument();
    expect(screen.getByText('Concert')).toBeInTheDocument();
    expect(screen.getByTestId('ticket-count')).toHaveTextContent('1');
    expect(screen.getByRole('button', { name: /Book 1 ticket/ })).toHaveTextContent('₹500');
  });

  it('updates the total as the ticket count changes', async () => {
    mockFetch({ ...me, ...listOf(makeEvent({ id: 3, pricePaise: 50_000 })) });
    renderApp('/events/3', asha);
    await screen.findByRole('heading', { level: 1 });
    await userEvent.click(screen.getByRole('button', { name: 'More tickets' }));
    await userEvent.click(screen.getByRole('button', { name: 'More tickets' }));
    expect(screen.getByTestId('ticket-count')).toHaveTextContent('3');
    expect(screen.getByRole('button', { name: /Book 3 tickets/ })).toHaveTextContent('₹1,500');
  });

  it('keeps the count between 1 and the seats left', async () => {
    mockFetch({ ...me, ...listOf(makeEvent({ id: 3, seatsAvailable: 2 })) });
    renderApp('/events/3', asha);
    await screen.findByRole('heading', { level: 1 });
    expect(screen.getByRole('button', { name: 'Fewer tickets' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'More tickets' }));
    expect(screen.getByTestId('ticket-count')).toHaveTextContent('2');
    expect(screen.getByRole('button', { name: 'More tickets' })).toBeDisabled();
  });

  it('books, shows a reference to quote at the door, and lowers the seats left', async () => {
    const fetchMock = mockFetch({
      ...me,
      ...listOf(makeEvent({ id: 3, seatsAvailable: 10, pricePaise: 50_000 })),
      'POST /api/events/3/book': () => ({ status: 201, body: { booking: { id: 42, eventId: 3, tickets: 2, pricePaise: 50_000, totalPaise: 100_000, status: 'confirmed', bookedAt: new Date().toISOString(), cancelledAt: null } } }),
    });
    renderApp('/events/3', asha);
    await screen.findByRole('heading', { level: 1 });
    await userEvent.click(screen.getByRole('button', { name: 'More tickets' }));
    await userEvent.click(screen.getByRole('button', { name: /Book 2 tickets/ }));
    const confirmation = await screen.findByRole('status');
    expect(confirmation).toHaveTextContent('TP-000042');
    expect(screen.getByRole('link', { name: 'View my bookings' })).toHaveAttribute('href', '/bookings');
    expect(screen.getByText('Only 8 seats left')).toBeInTheDocument();
    const post = fetchMock.mock.calls.find(([u]) => String(u).endsWith('/book'))!;
    expect(JSON.parse(String(post[1]!.body))).toEqual({ tickets: 2 });
  });

  it('shows the server message when the booking is refused', async () => {
    mockFetch({
      ...me,
      ...listOf(makeEvent({ id: 3 })),
      'POST /api/events/3/book': () => ({ status: 409, body: { error: 'Only 1 seat left' } }),
    });
    renderApp('/events/3', asha);
    await userEvent.click(await screen.findByRole('button', { name: /Book 1 ticket/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Only 1 seat left');
  });

  it('disables booking and says why when the event is sold out', async () => {
    mockFetch({ ...me, ...listOf(makeEvent({ id: 3, seatsAvailable: 0 })) });
    renderApp('/events/3', asha);
    const button = await screen.findByRole('button', { name: 'Sold out' });
    expect(button).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'More tickets' })).not.toBeInTheDocument();
  });

  it('disables booking and says why when the event has already started', async () => {
    mockFetch({ ...me, ...listOf(makeEvent({ id: 3, startsAt: new Date(Date.now() - 3_600_000).toISOString() })) });
    renderApp('/events/3', asha);
    const button = await screen.findByRole('button', { name: 'Event has started' });
    expect(button).toBeDisabled();
  });

  it('says the event was not found for an unknown id, and still has one h1', async () => {
    mockFetch({ ...me, ...listOf(makeEvent({ id: 3 })) });
    renderApp('/events/999', asha);
    expect(await screen.findByRole('heading', { level: 1, name: 'Event not found' })).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('link', { name: /all events/i })).toHaveAttribute('href', '/');
  });
});
