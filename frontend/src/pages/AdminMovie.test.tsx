import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { boss, makeEvent, mockFetch, renderApp } from '../test/utils';

const me = { 'GET /api/auth/me': () => ({ body: { user: boss } }) };
const list = (...events: ReturnType<typeof makeEvent>[]) => ({ 'GET /api/events/search': () => ({ body: { events } }) });

async function openAddMovie() {
  await userEvent.click(await screen.findByRole('button', { name: 'Add event' }));
  const dialog = screen.getByRole('dialog', { name: 'Add event' });
  await userEvent.selectOptions(within(dialog).getByLabelText('Category'), 'Movie');
  return dialog;
}

describe('adding a movie', () => {
  it('shows a screen choice and the three fixed layers of 50 seats, with no add-section controls', async () => {
    mockFetch({ ...me, ...list() });
    renderApp('/admin', boss);
    const dialog = await openAddMovie();
    expect(within(dialog).getByLabelText('Screen')).toBeInTheDocument();
    for (const name of ['Standard', 'Prime', 'Recliner']) {
      const layer = within(dialog).getByRole('group', { name });
      expect(layer).toHaveTextContent('50 seats');
    }
    expect(within(dialog).queryByRole('button', { name: 'Add section' })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Remove section' })).not.toBeInTheDocument();
    expect(within(dialog).queryByLabelText('Section name')).not.toBeInTheDocument();
  });

  it('sends the screen and the three layers when saved', async () => {
    let created: any;
    mockFetch({
      ...me,
      ...list(),
      'POST /api/events': (body) => ((created = body), { status: 201, body: { event: makeEvent({ id: 9, code: 'TP-00009-QQQ', name: 'Space Run', category: 'movie', screen: 3 }) } }),
    });
    renderApp('/admin', boss);
    const dialog = await openAddMovie();
    await userEvent.type(within(dialog).getByLabelText('Name'), 'Space Run');
    await userEvent.type(within(dialog).getByLabelText('Starts at'), '2026-12-25T18:30');
    await userEvent.selectOptions(within(dialog).getByLabelText('Screen'), '3');
    await userEvent.type(within(dialog).getByLabelText('Venue name'), 'PVR');
    await userEvent.type(within(dialog).getByLabelText('Address line 1'), '4 Park Street');
    await userEvent.type(within(dialog).getByLabelText('City'), 'Kolkata');
    await userEvent.selectOptions(within(dialog).getByLabelText('State'), 'West Bengal');
    await userEvent.type(within(dialog).getByLabelText('Pincode'), '700016');
    const prices = ['250', '400', '550'];
    for (const [i, name] of ['Standard', 'Prime', 'Recliner'].entries()) {
      await userEvent.type(within(within(dialog).getByRole('group', { name })).getByLabelText('Price per ticket (₹)'), prices[i]!);
    }
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add event' }));
    expect(created.category).toBe('movie');
    expect(created.screen).toBe(3);
    expect(created.sections).toEqual([
      { name: 'Standard', seats: 50, pricePaise: 25_000, groupPrices: [] },
      { name: 'Prime', seats: 50, pricePaise: 40_000, groupPrices: [] },
      { name: 'Recliner', seats: 50, pricePaise: 55_000, groupPrices: [] },
    ]);
  });
});

describe('a movie trailer in the form', () => {
  it('has a trailer link box for a movie and sends it', async () => {
    let created: any;
    mockFetch({ ...me, ...list(), 'POST /api/events': (body) => ((created = body), { status: 201, body: { event: makeEvent({ id: 9, category: 'movie', screen: 1 }) } }) });
    renderApp('/admin', boss);
    const dialog = await openAddMovie();
    await userEvent.type(within(dialog).getByLabelText('Trailer link (YouTube)'), 'https://youtu.be/dQw4w9WgXcQ');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add event' }));
    expect(created.trailerUrl).toBe('https://youtu.be/dQw4w9WgXcQ');
  });

  it('has no trailer box for other events', async () => {
    mockFetch({ ...me, ...list() });
    renderApp('/admin', boss);
    await userEvent.click(await screen.findByRole('button', { name: 'Add event' }));
    expect(screen.queryByLabelText('Trailer link (YouTube)')).not.toBeInTheDocument();
  });
});

describe('editing a movie trailer', () => {
  it('sends the new link, and null when the box is cleared', async () => {
    const sent: any[] = [];
    const movie = makeEvent({ id: 9, name: 'Space Run', category: 'movie', screen: 1, trailerUrl: null });
    mockFetch({
      ...me,
      ...list(movie),
      'PUT /api/events/9': (body) => (sent.push(body), { body: { event: { ...movie, trailerUrl: body.trailerUrl } } }),
    });
    renderApp('/admin', boss);
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Space Run' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit event' });
    await userEvent.type(within(dialog).getByLabelText('Trailer link (YouTube)'), 'https://youtu.be/dQw4w9WgXcQ');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    expect(sent[0].trailerUrl).toBe('https://youtu.be/dQw4w9WgXcQ');
  });
});
