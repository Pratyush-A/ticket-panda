import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { asha, makeEvent, makeSection, mockFetch, renderApp } from '../test/utils';

const me = { 'GET /api/auth/me': () => ({ body: { user: asha } }) };

const movie = () =>
  makeEvent({
    id: 9,
    name: 'Space Run',
    category: 'movie',
    screen: 2,
    sections: [
      makeSection({ id: 31, name: 'Standard', seatsAvailable: 50, pricePaise: 25_000 }),
      makeSection({ id: 32, name: 'Prime', seatsAvailable: 49, pricePaise: 40_000 }),
      makeSection({ id: 33, name: 'Recliner', seatsAvailable: 50, pricePaise: 55_000 }),
    ],
  });

const seatMap = (taken: string[] = ['F2']) => ({
  'GET /api/events/9/seats': () => ({
    body: { seatMap: { screen: 2, layers: [{ sectionId: 31, name: 'Standard' }, { sectionId: 32, name: 'Prime' }, { sectionId: 33, name: 'Recliner' }], taken } },
  }),
});

const routes = (extra = {}) => ({ ...me, 'GET /api/events/search': () => ({ body: { events: [movie()] } }), ...seatMap(), ...extra });

describe('movie event page', () => {
  it('shows the screen and the whole hall, every layer at once', async () => {
    mockFetch(routes());
    renderApp('/events/9', asha);
    expect(await screen.findByText('Screen 2')).toBeInTheDocument();
    for (const seat of ['A1', 'F1', 'K1']) expect(await screen.findByRole('button', { name: new RegExp(`^Seat ${seat}`) })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Seat F2, taken' })).toBeDisabled();
  });

  it('keeps booking off until a seat is chosen', async () => {
    mockFetch(routes());
    renderApp('/events/9', asha);
    await screen.findByRole('button', { name: 'Seat A1' });
    expect(screen.getByRole('button', { name: /^Book/ })).toBeDisabled();
    expect(screen.getByText(/choose at least one seat/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Seat A3' }));
    expect(screen.getByRole('button', { name: 'Book 1 ticket · ₹250' })).toBeEnabled();
  });

  it('prices seats from different layers together in one booking', async () => {
    mockFetch(routes());
    renderApp('/events/9', asha);
    for (const seat of ['A1', 'A2', 'F3', 'K4']) await userEvent.click(await screen.findByRole('button', { name: `Seat ${seat}` }));
    // 2 x 250 + 1 x 400 + 1 x 550
    expect(screen.getByRole('button', { name: 'Book 4 tickets · ₹1,450' })).toBeInTheDocument();
    const summary = screen.getByRole('list', { name: 'Your seats' });
    expect(within(summary).getByText(/Standard/)).toHaveTextContent('A1, A2');
    expect(within(summary).getByText(/Prime/)).toHaveTextContent('F3');
    expect(within(summary).getByText(/Recliner/)).toHaveTextContent('K4');
  });

  it('sends every chosen seat in one request and shows the confirmation', async () => {
    let sent: unknown;
    mockFetch(
      routes({
        'POST /api/events/9/book': (body: unknown) => (
          (sent = body),
          {
            status: 201,
            body: {
              booking: { id: 5, eventId: 9, section: { id: 31, name: 'Standard' }, tickets: 2, seats: ['A1', 'A2'], pricePaise: 25_000, totalPaise: 50_000, status: 'confirmed' },
              bookings: [
                { id: 5, eventId: 9, section: { id: 31, name: 'Standard' }, tickets: 2, seats: ['A1', 'A2'], pricePaise: 25_000, totalPaise: 50_000, status: 'confirmed' },
                { id: 6, eventId: 9, section: { id: 32, name: 'Prime' }, tickets: 1, seats: ['F3'], pricePaise: 40_000, totalPaise: 40_000, status: 'confirmed' },
              ],
            },
          }
        ),
      }),
    );
    renderApp('/events/9', asha);
    for (const seat of ['A1', 'A2', 'F3']) await userEvent.click(await screen.findByRole('button', { name: `Seat ${seat}` }));
    await userEvent.click(screen.getByRole('button', { name: /^Book 3 tickets/ }));
    const done = await screen.findByRole('status');
    expect(sent).toEqual({ seats: ['A1', 'A2', 'F3'] });
    expect(done).toHaveTextContent('A1, A2');
    expect(done).toHaveTextContent('F3');
    expect(done).toHaveTextContent('₹900');
  });

  it('uses a layer group price and stops at its limit', async () => {
    const event = movie();
    event.sections[0] = makeSection({ id: 31, name: 'Standard', seatsAvailable: 50, pricePaise: 25_000, groupPrices: [{ tickets: 2, totalPaise: 45_000 }] });
    mockFetch(routes({ 'GET /api/events/search': () => ({ body: { events: [event] } }) }));
    renderApp('/events/9', asha);
    await userEvent.click(await screen.findByRole('button', { name: 'Seat A1' }));
    await userEvent.click(screen.getByRole('button', { name: 'Seat A2' }));
    expect(screen.getByRole('button', { name: 'Book 2 tickets · ₹450' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Seat A3' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Seat F1' })).toBeEnabled();
    expect(screen.getByText(/up to 2 tickets of standard/i)).toBeInTheDocument();
  });

  it('shows the server message when a seat was just taken', async () => {
    mockFetch(routes({ 'POST /api/events/9/book': () => ({ status: 409, body: { error: 'Seat F3 was just taken. Please choose other seats.' } }) }));
    renderApp('/events/9', asha);
    await userEvent.click(await screen.findByRole('button', { name: 'Seat F3' }));
    await userEvent.click(screen.getByRole('button', { name: /^Book 1 ticket/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Seat F3 was just taken');
  });

  it('offers the 3D view for a movie, and not for any other event', async () => {
    mockFetch(routes());
    const { unmount } = renderApp('/events/9', asha);
    expect(await screen.findByRole('button', { name: /3d view/i })).toBeInTheDocument();
    unmount();
    mockFetch({ ...me, 'GET /api/events/search': () => ({ body: { events: [makeEvent({ id: 9 })] } }) });
    renderApp('/events/9', asha);
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('button', { name: /3d view/i })).not.toBeInTheDocument();
  });
});

describe('movie trailer on the event page', () => {
  const withTrailer = (url: string | null) => ({
    ...routes(),
    'GET /api/events/search': () => ({ body: { events: [{ ...movie(), trailerUrl: url }] } }),
  });

  it('opens the trailer in a YouTube player', async () => {
    mockFetch(withTrailer('https://www.youtube.com/watch?v=dQw4w9WgXcQ'));
    renderApp('/events/9', asha);
    await userEvent.click(await screen.findByRole('button', { name: 'Watch trailer' }));
    const player = screen.getByTitle(/trailer/i);
    expect(player.getAttribute('src')).toBe('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0&autoplay=1&playsinline=1');
  });

  it('shows no trailer button when the movie has none', async () => {
    mockFetch(withTrailer(null));
    renderApp('/events/9', asha);
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByRole('button', { name: 'Watch trailer' })).not.toBeInTheDocument();
  });
});
