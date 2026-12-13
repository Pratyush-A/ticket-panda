import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { boss, makeEvent, mockFetch, renderApp } from '../test/utils';

const me = { 'GET /api/auth/me': () => ({ body: { user: boss } }) };
const list = (...events: ReturnType<typeof makeEvent>[]) => ({ 'GET /api/events/search': () => ({ body: { events } }) });

describe('admin page', () => {
  it('lists events with an Edit, Add seats and Delete action for each', async () => {
    mockFetch({ ...me, ...list(makeEvent({ id: 1, name: 'Rock Night' })) });
    renderApp('/admin', boss);
    expect(await screen.findByRole('heading', { level: 1, name: 'Manage events' })).toBeInTheDocument();
    expect(await screen.findByText('ROCK-001')).toBeInTheDocument();
    for (const action of ['Edit', 'Add seats to', 'Delete']) {
      expect(screen.getByRole('button', { name: `${action} Rock Night`.replace('Add seats to Rock', 'Add seats to Rock') })).toBeInTheDocument();
    }
  });

  it('adds an event: converts rupees to paise and the local time to a standard timestamp', async () => {
    let created: any;
    const fetchMock = mockFetch({
      ...me,
      ...list(),
      'POST /api/events': (body) => ((created = body), { status: 201, body: { event: makeEvent({ id: 9, ...body }) } }),
    });
    renderApp('/admin', boss);
    await userEvent.click(await screen.findByRole('button', { name: 'Add event' }));
    const dialog = screen.getByRole('dialog', { name: 'Add event' });
    await userEvent.type(within(dialog).getByLabelText('Event code'), 'JAZZ-7');
    await userEvent.type(within(dialog).getByLabelText('Name'), 'Jazz Evening');
    await userEvent.type(within(dialog).getByLabelText('Venue'), 'Blue Room');
    await userEvent.selectOptions(within(dialog).getByLabelText('Category'), 'Theatre');
    await userEvent.type(within(dialog).getByLabelText('Starts at'), '2026-12-25T18:30');
    await userEvent.type(within(dialog).getByLabelText('Price per ticket (₹)'), '799.50');
    await userEvent.type(within(dialog).getByLabelText('Seats available'), '120');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add event' }));
    expect(created).toEqual({
      code: 'JAZZ-7', name: 'Jazz Evening', venue: 'Blue Room', category: 'theatre',
      startsAt: new Date('2026-12-25T18:30').toISOString(), pricePaise: 79_950, seatsAvailable: 120,
    });
    expect(await screen.findByText('JAZZ-7')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalled();
  });

  it('shows a duplicate code error beside the code field', async () => {
    mockFetch({
      ...me,
      ...list(),
      'POST /api/events': () => ({ status: 409, body: { error: 'An event with this code already exists', fields: { code: 'This code is already used' } } }),
    });
    renderApp('/admin', boss);
    await userEvent.click(await screen.findByRole('button', { name: 'Add event' }));
    const dialog = screen.getByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText('Event code'), 'ROCK-001');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add event' }));
    expect(await within(dialog).findByText('This code is already used')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Event code')).toHaveAccessibleDescription('This code is already used');
  });

  it('edits an event with its values filled in, and never sends seats', async () => {
    let sent: any;
    mockFetch({
      ...me,
      ...list(makeEvent({ id: 1, name: 'Rock Night', pricePaise: 50_000 })),
      'PUT /api/events/1': (body) => ((sent = body), { body: { event: makeEvent({ id: 1, name: body.name, pricePaise: body.pricePaise }) } }),
    });
    renderApp('/admin', boss);
    await userEvent.click(await screen.findByRole('button', { name: 'Edit Rock Night' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit event' });
    expect(within(dialog).getByLabelText('Name')).toHaveValue('Rock Night');
    expect(within(dialog).getByLabelText('Price per ticket (₹)')).toHaveValue(500);
    expect(within(dialog).queryByLabelText('Seats available')).not.toBeInTheDocument();
    await userEvent.clear(within(dialog).getByLabelText('Name'));
    await userEvent.type(within(dialog).getByLabelText('Name'), 'Rock Night II');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Rock Night II')).toBeInTheDocument();
    expect(sent).not.toHaveProperty('seatsAvailable');
    expect(sent.name).toBe('Rock Night II');
  });

  it('adds seats and shows the new total', async () => {
    mockFetch({
      ...me,
      ...list(makeEvent({ id: 1, name: 'Rock Night', seatsAvailable: 10 })),
      'POST /api/events/1/add-seats': (body) => ({ body: { event: makeEvent({ id: 1, name: 'Rock Night', seatsAvailable: 10 + body.seats }) } }),
    });
    renderApp('/admin', boss);
    await userEvent.click(await screen.findByRole('button', { name: 'Add seats to Rock Night' }));
    const dialog = screen.getByRole('dialog', { name: 'Add seats' });
    await userEvent.type(within(dialog).getByLabelText('Seats to add'), '50');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add seats' }));
    expect(await screen.findByText('60 seats')).toBeInTheDocument();
  });

  it('asks before deleting, and removes the event once confirmed', async () => {
    mockFetch({ ...me, ...list(makeEvent({ id: 1, name: 'Rock Night' })), 'DELETE /api/events/1': () => ({ status: 204 }) });
    renderApp('/admin', boss);
    await userEvent.click(await screen.findByRole('button', { name: 'Delete Rock Night' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('Rock Night');
    await userEvent.click(screen.getByRole('button', { name: 'Yes, delete event' }));
    expect(await screen.findByText(/No events yet/)).toBeInTheDocument();
  });

  it('shows the reason inside the dialog when an event with bookings cannot be deleted', async () => {
    mockFetch({
      ...me,
      ...list(makeEvent({ id: 1, name: 'Rock Night' })),
      'DELETE /api/events/1': () => ({ status: 409, body: { error: 'This event has bookings, so it cannot be deleted' } }),
    });
    renderApp('/admin', boss);
    await userEvent.click(await screen.findByRole('button', { name: 'Delete Rock Night' }));
    await userEvent.click(screen.getByRole('button', { name: 'Yes, delete event' }));
    expect(await within(screen.getByRole('dialog')).findByRole('alert')).toHaveTextContent(/has bookings/);
    expect(screen.getByText('ROCK-001')).toBeInTheDocument();
  });
});
