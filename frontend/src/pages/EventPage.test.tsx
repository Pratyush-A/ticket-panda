import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { asha, makeEvent, makeSection, mockFetch, renderApp } from '../test/utils';

const me = { 'GET /api/auth/me': () => ({ body: { user: asha } }) };
const list = (...events: ReturnType<typeof makeEvent>[]) => ({ 'GET /api/events/search': () => ({ body: { events } }) });

const corners = () =>
  makeEvent({
    id: 7,
    name: 'Cup Final',
    venue: { name: 'City Stadium', addressLine1: '1 Stadium Road', addressLine2: 'Near Metro', addressLine3: 'Gate 4', city: 'Mumbai', state: 'Maharashtra', pincode: '400001' },
    sections: [
      makeSection({ id: 21, name: 'Corner A', seatsAvailable: 40, pricePaise: 150_000, groupPrices: [{ tickets: 3, totalPaise: 330_000 }, { tickets: 6, totalPaise: 600_000 }] }),
      makeSection({ id: 22, name: 'Corner B', seatsAvailable: 5, pricePaise: 100_000, groupPrices: [{ tickets: 3, totalPaise: 240_000 }] }),
    ],
  });

describe('event page', () => {
  it('shows the event with its full address', async () => {
    mockFetch({ ...me, ...list(corners()) });
    renderApp('/events/7', asha);
    expect(await screen.findByRole('heading', { level: 1, name: 'Cup Final' })).toBeInTheDocument();
    const place = screen.getByText(/City Stadium/).closest('dd')!;
    expect(place).toHaveTextContent('1 Stadium Road');
    expect(place).toHaveTextContent('Near Metro');
    expect(place).toHaveTextContent('Gate 4');
    expect(place).toHaveTextContent('Mumbai, Maharashtra 400001');
  });

  it('lists every section with its price, its group prices and its seats', async () => {
    mockFetch({ ...me, ...list(corners()) });
    renderApp('/events/7', asha);
    const group = await screen.findByRole('radiogroup', { name: 'Ticket section' });
    const a = within(group).getByRole('radio', { name: /Corner A/ });
    const label = a.closest('label')!;
    expect(label).toHaveTextContent('₹1,500');
    expect(label).toHaveTextContent('3 tickets: ₹3,300');
    expect(label).toHaveTextContent('6 tickets: ₹6,000');
    expect(label).toHaveTextContent('40 seats');
    expect(within(group).getByRole('radio', { name: /Corner B/ }).closest('label')).toHaveTextContent('Only 5 seats left');
  });

  it('starts on the first section that still has seats', async () => {
    const event = makeEvent({ id: 7, sections: [makeSection({ id: 21, name: 'Corner A', seatsAvailable: 0 }), makeSection({ id: 22, name: 'Corner B', seatsAvailable: 9 })] });
    mockFetch({ ...me, ...list(event) });
    renderApp('/events/7', asha);
    const group = await screen.findByRole('radiogroup', { name: 'Ticket section' });
    expect(within(group).getByRole('radio', { name: /Corner A/ })).toBeDisabled();
    expect(within(group).getByRole('radio', { name: /Corner B/ })).toBeChecked();
    expect(within(group).getByRole('radio', { name: /Corner A/ }).closest('label')).toHaveTextContent('Sold out');
  });

  it('charges the single price below the group size and the group price from it', async () => {
    mockFetch({ ...me, ...list(corners()) });
    renderApp('/events/7', asha);
    await screen.findByRole('radiogroup', { name: 'Ticket section' });
    const more = screen.getByRole('button', { name: 'More tickets' });
    expect(screen.getByRole('button', { name: 'Book 1 ticket · ₹1,500' })).toBeInTheDocument();
    await userEvent.click(more);
    expect(screen.getByRole('button', { name: 'Book 2 tickets · ₹3,000' })).toBeInTheDocument();
    expect(screen.queryByText(/group price applied/i)).not.toBeInTheDocument();
    await userEvent.click(more);
    expect(screen.getByRole('button', { name: 'Book 3 tickets · ₹3,300' })).toBeInTheDocument();
    expect(screen.getByText(/group price applied/i)).toHaveTextContent('you save ₹1,200');
    // A fourth ticket is a group of 3 plus one single ticket.
    await userEvent.click(more);
    expect(screen.getByRole('button', { name: 'Book 4 tickets · ₹4,800' })).toBeInTheDocument();
  });

  it('prices each corner on its own terms and stops at the largest group size, asking for a second booking after that', async () => {
    mockFetch({ ...me, ...list(corners()) });
    renderApp('/events/7', asha);
    await userEvent.click(await screen.findByRole('radio', { name: /Corner B/ }));
    const more = screen.getByRole('button', { name: 'More tickets' });
    await userEvent.click(more);
    await userEvent.click(more);
    expect(screen.getByRole('button', { name: 'Book 3 tickets · ₹2,400' })).toBeInTheDocument();
    for (let i = 0; i < 6; i++) await userEvent.click(more);
    expect(screen.getByTestId('ticket-count')).toHaveTextContent('3');
    expect(more).toBeDisabled();
    expect(screen.getByText('You can book up to 3 tickets at a time. For more tickets, make a second booking.')).toBeInTheDocument();
  });

  it('switching section brings the count back inside that section limit, and a section without group prices is limited only by its seats', async () => {
    const event = makeEvent({ id: 7, sections: [makeSection({ id: 21, name: 'Corner A', seatsAvailable: 40, pricePaise: 150_000, groupPrices: [{ tickets: 6, totalPaise: 600_000 }] }), makeSection({ id: 22, name: 'Lounge', seatsAvailable: 5, pricePaise: 500_000 })] });
    mockFetch({ ...me, ...list(event) });
    renderApp('/events/7', asha);
    const more = await screen.findByRole('button', { name: 'More tickets' });
    for (let i = 0; i < 9; i++) await userEvent.click(more);
    expect(screen.getByTestId('ticket-count')).toHaveTextContent('6');
    await userEvent.click(screen.getByRole('radio', { name: /Lounge/ }));
    expect(screen.queryByText(/second booking/i)).not.toBeInTheDocument();
    expect(screen.getByTestId('ticket-count')).toHaveTextContent('1');
    for (let i = 0; i < 9; i++) await userEvent.click(screen.getByRole('button', { name: 'More tickets' }));
    expect(screen.getByTestId('ticket-count')).toHaveTextContent('5');
  });

  it('books the chosen section and shows the section, tickets and total', async () => {
    let sent: any;
    mockFetch({
      ...me,
      ...list(corners()),
      'POST /api/events/7/book': (body) => ((sent = body), { status: 201, body: { booking: { id: 42, eventId: 7, section: { id: 22, name: 'Corner B' }, tickets: 3, pricePaise: 80_000, totalPaise: 240_000, status: 'confirmed' } } }),
    });
    renderApp('/events/7', asha);
    await userEvent.click(await screen.findByRole('radio', { name: /Corner B/ }));
    const more = screen.getByRole('button', { name: 'More tickets' });
    await userEvent.click(more);
    await userEvent.click(more);
    await userEvent.click(screen.getByRole('button', { name: /^Book 3 tickets/ }));
    const done = await screen.findByRole('status');
    expect(sent).toEqual({ sectionId: 22, tickets: 3 });
    expect(done).toHaveTextContent('TP-000042');
    expect(done).toHaveTextContent('Corner B');
    expect(done).toHaveTextContent('₹2,400');
    expect(within(screen.getByRole('radio', { name: /Corner B/ }).closest('label')!).getByText('Only 2 seats left')).toBeInTheDocument();
  });

  it('shows the server message when booking is refused', async () => {
    mockFetch({ ...me, ...list(corners()), 'POST /api/events/7/book': () => ({ status: 409, body: { error: 'Only 1 seat left' } }) });
    renderApp('/events/7', asha);
    await userEvent.click(await screen.findByRole('button', { name: /^Book 1 ticket/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Only 1 seat left');
  });

  it('says sold out and disables booking when every section is full', async () => {
    mockFetch({ ...me, ...list(makeEvent({ id: 7, sections: [makeSection({ seatsAvailable: 0 })] })) });
    renderApp('/events/7', asha);
    expect(await screen.findByRole('button', { name: 'Sold out' })).toBeDisabled();
  });

  it('shows a not-found page for an event that is not in the list', async () => {
    mockFetch({ ...me, ...list() });
    renderApp('/events/999', asha);
    expect(await screen.findByRole('heading', { level: 1, name: 'Event not found' })).toBeInTheDocument();
  });

  it('shows the thumbnail when the event has one', async () => {
    mockFetch({ ...me, ...list(makeEvent({ id: 7, thumbnailUrl: '/api/events/7/thumbnail?v=3' })) });
    renderApp('/events/7', asha);
    await screen.findByRole('heading', { level: 1 });
    expect(document.querySelector('img')?.getAttribute('src')).toMatch(/\/api\/events\/7\/thumbnail\?v=3$/);
  });
});
