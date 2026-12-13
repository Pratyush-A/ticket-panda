import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { asha, makeBooking, mockFetch, renderApp } from '../test/utils';

const me = { 'GET /api/auth/me': () => ({ body: { user: asha } }) };
const mine = (...bookings: ReturnType<typeof makeBooking>[]) => ({ 'GET /api/bookings/me': () => ({ body: { bookings } }) });

describe('my bookings page', () => {
  it('lists each booking with its reference, event, tickets, total and status', async () => {
    mockFetch({ ...me, ...mine(makeBooking({ id: 42, tickets: 2, totalPaise: 100_000 })) });
    renderApp('/bookings', asha);
    const row = (await screen.findByText('TP-000042')).closest('li')!;
    expect(within(row).getByText('Rock Night')).toBeInTheDocument();
    expect(within(row).getByText(/General/)).toBeInTheDocument();
    expect(within(row).getByText(/Bengaluru/)).toBeInTheDocument();
    expect(within(row).getByText(/2 tickets/)).toBeInTheDocument();
    expect(within(row).getByText('₹1,000')).toBeInTheDocument();
    expect(within(row).getByText('Confirmed')).toBeInTheDocument();
  });

  it('offers Cancel only where the server says the booking can still be cancelled', async () => {
    mockFetch({
      ...me,
      ...mine(
        makeBooking({ id: 1, canCancel: true }),
        makeBooking({ id: 2, canCancel: false, status: 'cancelled', cancelledAt: new Date().toISOString() }),
        makeBooking({ id: 3, canCancel: false }),
      ),
    });
    renderApp('/bookings', asha);
    await screen.findByText('TP-000001');
    expect(screen.getAllByRole('button', { name: /^Cancel booking/ })).toHaveLength(1);
    expect(screen.getByText('Cancelled')).toBeInTheDocument();
  });

  it('asks to confirm, and keeps the booking if the person backs out', async () => {
    const fetchMock = mockFetch({ ...me, ...mine(makeBooking({ id: 42 })) });
    renderApp('/bookings', asha);
    await userEvent.click(await screen.findByRole('button', { name: /^Cancel booking TP-000042/ }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent(/seats go back/i);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Keep booking' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([u]) => String(u).includes('/cancel'))).toBe(false);
  });

  it('cancels after confirming, and the row becomes Cancelled without a Cancel button', async () => {
    mockFetch({
      ...me,
      ...mine(makeBooking({ id: 42 })),
      'POST /api/bookings/42/cancel': () => ({ body: { booking: { id: 42, status: 'cancelled' } } }),
    });
    renderApp('/bookings', asha);
    await userEvent.click(await screen.findByRole('button', { name: /^Cancel booking TP-000042/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Yes, cancel booking' }));
    expect(await screen.findByText('Cancelled')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Cancel booking/ })).not.toBeInTheDocument();
  });

  it('shows the server message inside the dialog when cancelling is refused', async () => {
    mockFetch({
      ...me,
      ...mine(makeBooking({ id: 42 })),
      'POST /api/bookings/42/cancel': () => ({ status: 409, body: { error: 'This event has started, so the booking can no longer be cancelled' } }),
    });
    renderApp('/bookings', asha);
    await userEvent.click(await screen.findByRole('button', { name: /^Cancel booking TP-000042/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Yes, cancel booking' }));
    expect(await within(screen.getByRole('dialog')).findByRole('alert')).toHaveTextContent(/has started/);
  });

  it('has a friendly empty state with a way to browse events, and one h1', async () => {
    mockFetch({ ...me, ...mine() });
    renderApp('/bookings', asha);
    expect(await screen.findByText(/no bookings yet/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Browse events/ })).toHaveAttribute('href', '/');
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });
});
