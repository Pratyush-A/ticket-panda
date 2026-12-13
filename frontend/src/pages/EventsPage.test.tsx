import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { asha, makeEvent, makeSection, mockFetch, renderApp } from '../test/utils';

const me = {
  'GET /api/auth/me': () => ({ body: { user: asha } }),
  'GET /api/events/filters': () => ({ body: { cities: ['Bengaluru', 'Mumbai'], states: ['Karnataka', 'Maharashtra'] } }),
};

describe('events page', () => {
  it('lists upcoming events as rows with readable details and a link to each', async () => {
    mockFetch({
      ...me,
      'GET /api/events/search': () => ({
        body: { events: [makeEvent({ id: 5, name: 'Rock Night', category: 'concert', sections: [makeSection({ pricePaise: 50_000, seatsAvailable: 100 })] }), makeEvent({ id: 6, name: 'Tech Summit', category: 'conference', sections: [makeSection({ id: 12, pricePaise: 12_345_600, seatsAvailable: 3 })] })] },
      }),
    });
    renderApp('/', asha);
    const rockLink = await screen.findByRole('link', { name: /Rock Night/ });
    expect(rockLink).toHaveAttribute('href', '/events/5');
    const rock = rockLink.closest('li')!;
    expect(within(rock).getByText('Concert')).toBeInTheDocument();
    expect(within(rock).getByText(/City Arena/)).toBeInTheDocument();
    expect(within(rock).getByText(/Bengaluru/)).toBeInTheDocument();
    expect(within(rock).getByText('₹500')).toBeInTheDocument();
    expect(within(rock).getByText('100 seats')).toBeInTheDocument();
    expect(within(rock).getByText(/\d{1,2}:\d{2}/)).toBeInTheDocument();
    const summit = screen.getByRole('link', { name: /Tech Summit/ }).closest('li')!;
    expect(within(summit).getByText('₹1,23,456')).toBeInTheDocument();
    expect(within(summit).getByText('Only 3 seats left')).toBeInTheDocument();
    // The raw category code from the API never reaches the screen.
    expect(screen.queryByText('concert')).not.toBeInTheDocument();
  });

  it('marks a sold-out event as sold out', async () => {
    mockFetch({ ...me, 'GET /api/events/search': () => ({ body: { events: [makeEvent({ sections: [makeSection({ seatsAvailable: 0 })] })] } }) });
    renderApp('/', asha);
    expect(await screen.findByText('Sold out')).toBeInTheDocument();
  });

  it('says so, with a way out, when nothing matches', async () => {
    const fetchMock = mockFetch({ ...me, 'GET /api/events/search': () => ({ body: { events: [] } }) });
    renderApp('/', asha);
    expect(await screen.findByText(/No events match/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(fetchMock.mock.calls.filter(([u]) => String(u).includes('/search')).length).toBeGreaterThanOrEqual(2);
  });

  it('sends every filled filter to the search, with prices converted from rupees to paise', async () => {
    const fetchMock = mockFetch({ ...me, 'GET /api/events/search': () => ({ body: { events: [makeEvent()] } }) });
    renderApp('/', asha);
    await screen.findByRole('link', { name: /Rock Night/ });
    await userEvent.type(screen.getByLabelText('Search by name'), 'rock');
    await userEvent.type(screen.getByLabelText('Venue'), 'arena');
    await userEvent.selectOptions(screen.getByLabelText('State'), 'Karnataka');
    await userEvent.selectOptions(screen.getByLabelText('City'), 'Bengaluru');
    await userEvent.selectOptions(screen.getByLabelText('Category'), 'Concert');
    await userEvent.type(screen.getByLabelText('Lowest price (₹)'), '100');
    await userEvent.type(screen.getByLabelText('Highest price (₹)'), '2500.50');
    await userEvent.type(screen.getByLabelText('From date'), '2026-12-20');
    await userEvent.type(screen.getByLabelText('To date'), '2026-12-31');
    await userEvent.click(screen.getByRole('button', { name: 'Search' }));
    const searchCalls = fetchMock.mock.calls.filter(([u]) => String(u).includes('/search'));
    const params = new URL(String(searchCalls.at(-1)![0]), 'http://x').searchParams;
    expect(params.get('name')).toBe('rock');
    expect(params.get('venue')).toBe('arena');
    expect(params.get('state')).toBe('Karnataka');
    expect(params.get('city')).toBe('Bengaluru');
    expect(params.get('category')).toBe('concert');
    expect(params.get('minPrice')).toBe('10000');
    expect(params.get('maxPrice')).toBe('250050');
    expect(new Date(params.get('from')!).getTime()).toBeLessThan(new Date(params.get('to')!).getTime());
    expect(params.get('from')).toMatch(/^2026-12-(19|20)T/);
  });

  it('offers only the cities and states that have events, and starts with all of them', async () => {
    mockFetch({ ...me, 'GET /api/events/search': () => ({ body: { events: [makeEvent()] } }) });
    renderApp('/', asha);
    await screen.findByRole('link', { name: /Rock Night/ });
    const state = screen.getByLabelText('State');
    expect(within(state).getAllByRole('option').map((o) => o.textContent)).toEqual(['All states', 'Karnataka', 'Maharashtra']);
    expect(within(screen.getByLabelText('City')).getAllByRole('option').map((o) => o.textContent)).toEqual(['All cities', 'Bengaluru', 'Mumbai']);
  });

  it('shows the cheapest price as a "From" price when an event has group prices', async () => {
    mockFetch({
      ...me,
      'GET /api/events/search': () => ({ body: { events: [makeEvent({ sections: [makeSection({ pricePaise: 150_000, groupPrices: [{ minTickets: 3, pricePaise: 90_000 }] })] })] } }),
    });
    renderApp('/', asha);
    const card = (await screen.findByRole('link', { name: /Rock Night/ })).closest('li')!;
    expect(within(card).getByText('From')).toBeInTheDocument();
    expect(within(card).getByText('₹900')).toBeInTheDocument();
  });

  it('shows the thumbnail of an event that has one, from the API address', async () => {
    mockFetch({ ...me, 'GET /api/events/search': () => ({ body: { events: [makeEvent({ thumbnailUrl: '/api/events/1/thumbnail?v=5' })] } }) });
    renderApp('/', asha);
    const card = (await screen.findByRole('link', { name: /Rock Night/ })).closest('li')!;
    expect(card.querySelector('img')?.getAttribute('src')).toMatch(/\/api\/events\/1\/thumbnail\?v=5$/);
  });

  it('shows a plain message and a Retry button when the list cannot load', async () => {
    let fail = true;
    mockFetch({
      ...me,
      'GET /api/events/search': () => (fail ? { status: 500, body: { error: 'Something went wrong' } } : { body: { events: [makeEvent()] } }),
    });
    renderApp('/', asha);
    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong');
    fail = false;
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('link', { name: /Rock Night/ })).toBeInTheDocument();
  });

  it('has one h1', async () => {
    mockFetch({ ...me, 'GET /api/events/search': () => ({ body: { events: [] } }) });
    renderApp('/', asha);
    await screen.findByText(/No events match/);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });
});
