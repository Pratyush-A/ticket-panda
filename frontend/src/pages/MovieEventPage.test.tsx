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
  it('shows the screen and a seat grid for the chosen layer', async () => {
    mockFetch(routes());
    renderApp('/events/9', asha);
    expect(await screen.findByText('Screen 2')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Seat A1' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: /Prime/ }));
    expect(screen.getByRole('button', { name: 'Seat F1' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Seat F2, taken' })).toBeDisabled();
  });

  it('keeps booking off until as many seats are chosen as tickets', async () => {
    mockFetch(routes());
    renderApp('/events/9', asha);
    await screen.findByRole('button', { name: 'Seat A1' });
    expect(screen.getByRole('button', { name: /^Book 1 ticket/ })).toBeDisabled();
    expect(screen.getByText(/choose 1 seat/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Seat A3' }));
    expect(screen.getByRole('button', { name: /^Book 1 ticket/ })).toBeEnabled();
  });

  it('sends the chosen seats with the booking and shows them', async () => {
    let sent: unknown;
    mockFetch(
      routes({
        'POST /api/events/9/book': (body: unknown) => (
          (sent = body),
          { status: 201, body: { booking: { id: 5, eventId: 9, section: { id: 32, name: 'Prime' }, tickets: 2, seats: ['F3', 'F4'], pricePaise: 40_000, totalPaise: 80_000, status: 'confirmed' } } }
        ),
      }),
    );
    renderApp('/events/9', asha);
    await userEvent.click(await screen.findByRole('radio', { name: /Prime/ }));
    await userEvent.click(screen.getByRole('button', { name: 'More tickets' }));
    await userEvent.click(screen.getByRole('button', { name: 'Seat F3' }));
    await userEvent.click(screen.getByRole('button', { name: 'Seat F4' }));
    await userEvent.click(screen.getByRole('button', { name: /^Book 2 tickets/ }));
    const done = await screen.findByRole('status');
    expect(sent).toEqual({ sectionId: 32, tickets: 2, seats: ['F3', 'F4'] });
    expect(within(done).getByText(/F3, F4/)).toBeInTheDocument();
  });

  it('drops chosen seats when the number of tickets goes down', async () => {
    mockFetch(routes());
    renderApp('/events/9', asha);
    await screen.findByRole('button', { name: 'Seat A1' });
    await userEvent.click(screen.getByRole('button', { name: 'More tickets' }));
    await userEvent.click(screen.getByRole('button', { name: 'Seat A1' }));
    await userEvent.click(screen.getByRole('button', { name: 'Seat A2' }));
    await userEvent.click(screen.getByRole('button', { name: 'Fewer tickets' }));
    expect(screen.getAllByRole('button', { pressed: true })).toHaveLength(1);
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
