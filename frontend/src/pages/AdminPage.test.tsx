import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { boss, makeEvent, makeSection, mockFetch, renderApp } from '../test/utils';

const me = { 'GET /api/auth/me': () => ({ body: { user: boss } }) };
const list = (...events: ReturnType<typeof makeEvent>[]) => ({ 'GET /api/events/search': () => ({ body: { events } }) });

const PNG = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));
const pngFile = (name = 'poster.png') => new File([PNG], name, { type: 'image/png' });

async function openAdd() {
  await userEvent.click(await screen.findByRole('button', { name: 'Add event' }));
  return screen.getByRole('dialog', { name: 'Add event' });
}

async function fillBasics(dialog: HTMLElement) {
  await userEvent.type(within(dialog).getByLabelText('Name'), 'Jazz Evening');
  await userEvent.selectOptions(within(dialog).getByLabelText('Category'), 'Theatre');
  await userEvent.type(within(dialog).getByLabelText('Starts at'), '2026-12-25T18:30');
  await userEvent.type(within(dialog).getByLabelText('Venue name'), 'Blue Room');
  await userEvent.type(within(dialog).getByLabelText('Address line 1'), '4 Park Street');
  await userEvent.type(within(dialog).getByLabelText('Address line 2'), 'Opposite the metro');
  await userEvent.type(within(dialog).getByLabelText('City'), 'Kolkata');
  await userEvent.selectOptions(within(dialog).getByLabelText('State'), 'West Bengal');
  await userEvent.type(within(dialog).getByLabelText('Pincode'), '700016');
}

describe('admin page', () => {
  it('lists events with their generated code, city, from price and seats, and an action row for each', async () => {
    mockFetch({ ...me, ...list(makeEvent({ id: 1, code: 'TP-00007-K3X', name: 'Rock Night' })) });
    renderApp('/admin', boss);
    expect(await screen.findByRole('heading', { level: 1, name: 'Manage events' })).toBeInTheDocument();
    expect(await screen.findByText('TP-00007-K3X')).toBeInTheDocument();
    expect(screen.getByText(/Bengaluru/)).toBeInTheDocument();
    for (const action of ['Edit Rock Night', 'Add seats to Rock Night', 'Delete Rock Night']) {
      expect(screen.getByRole('button', { name: action })).toBeInTheDocument();
    }
  });

  describe('adding an event', () => {
    it('has no code box: the code is made for you', async () => {
      mockFetch({ ...me, ...list() });
      renderApp('/admin', boss);
      const dialog = await openAdd();
      expect(within(dialog).queryByLabelText(/event code/i)).not.toBeInTheDocument();
      expect(within(dialog).getByText(/code is made for you/i)).toBeInTheDocument();
      expect(within(dialog).getByText(/largest group size is also the most tickets one booking can hold/i)).toBeInTheDocument();
    });

    it('sends the venue, every section and its group prices, with rupees as paise and local time as a timestamp', async () => {
      let created: any;
      mockFetch({
        ...me,
        ...list(),
        'POST /api/events': (body) => ((created = body), { status: 201, body: { event: makeEvent({ id: 9, code: 'TP-00009-QQQ', name: body.name }) } }),
      });
      renderApp('/admin', boss);
      const dialog = await openAdd();
      await fillBasics(dialog);

      const first = within(dialog).getByRole('group', { name: 'Section 1' });
      await userEvent.type(within(first).getByLabelText('Section name'), 'Corner A');
      await userEvent.type(within(first).getByLabelText('Seats'), '40');
      await userEvent.type(within(first).getByLabelText('Price per ticket (₹)'), '1500');
      await userEvent.click(within(first).getByRole('button', { name: 'Add group price' }));
      await userEvent.type(within(first).getByLabelText('Tickets in the group'), '3');
      await userEvent.type(within(first).getByLabelText('Total for the group (₹)'), '3300.50');

      await userEvent.click(within(dialog).getByRole('button', { name: 'Add section' }));
      const second = within(dialog).getByRole('group', { name: 'Section 2' });
      await userEvent.type(within(second).getByLabelText('Section name'), 'Corner B');
      await userEvent.type(within(second).getByLabelText('Seats'), '60');
      await userEvent.type(within(second).getByLabelText('Price per ticket (₹)'), '1000');

      await userEvent.click(within(dialog).getByRole('button', { name: 'Add event' }));
      expect(created).toEqual({
        name: 'Jazz Evening',
        category: 'theatre',
        startsAt: new Date('2026-12-25T18:30').toISOString(),
        venue: { name: 'Blue Room', addressLine1: '4 Park Street', addressLine2: 'Opposite the metro', addressLine3: '', city: 'Kolkata', state: 'West Bengal', pincode: '700016' },
        sections: [
          { name: 'Corner A', seats: 40, pricePaise: 150_000, groupPrices: [{ tickets: 3, totalPaise: 330_050 }] },
          { name: 'Corner B', seats: 60, pricePaise: 100_000, groupPrices: [] },
        ],
      });
      expect(await screen.findByText('TP-00009-QQQ')).toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('lets you remove a group price and a section you added by mistake', async () => {
      mockFetch({ ...me, ...list() });
      renderApp('/admin', boss);
      const dialog = await openAdd();
      const first = within(dialog).getByRole('group', { name: 'Section 1' });
      await userEvent.click(within(first).getByRole('button', { name: 'Add group price' }));
      expect(within(first).getByLabelText('Tickets in the group')).toBeInTheDocument();
      await userEvent.click(within(first).getByRole('button', { name: 'Remove group price' }));
      expect(within(first).queryByLabelText('Tickets in the group')).not.toBeInTheDocument();
      await userEvent.click(within(dialog).getByRole('button', { name: 'Add section' }));
      await userEvent.click(within(within(dialog).getByRole('group', { name: 'Section 2' })).getByRole('button', { name: 'Remove section' }));
      expect(within(dialog).queryByRole('group', { name: 'Section 2' })).not.toBeInTheDocument();
      expect(within(first).queryByRole('button', { name: 'Remove section' })).not.toBeInTheDocument();
    });

    it('attaches a thumbnail, previews it, and sends it as a data address', async () => {
      let created: any;
      mockFetch({ ...me, ...list(), 'POST /api/events': (body) => ((created = body), { status: 201, body: { event: makeEvent({ id: 9 }) } }) });
      renderApp('/admin', boss);
      const dialog = await openAdd();
      await fillBasics(dialog);
      const first = within(dialog).getByRole('group', { name: 'Section 1' });
      await userEvent.type(within(first).getByLabelText('Section name'), 'General');
      await userEvent.type(within(first).getByLabelText('Seats'), '10');
      await userEvent.type(within(first).getByLabelText('Price per ticket (₹)'), '100');
      await userEvent.upload(within(dialog).getByLabelText('Thumbnail image'), pngFile());
      expect(await within(dialog).findByAltText('Thumbnail preview')).toBeInTheDocument();
      await userEvent.click(within(dialog).getByRole('button', { name: 'Add event' }));
      await waitFor(() => expect(created).toBeDefined());
      expect(created.thumbnail).toMatch(/^data:image\/png;base64,/);
    });

    it('can remove the chosen thumbnail again', async () => {
      mockFetch({ ...me, ...list() });
      renderApp('/admin', boss);
      const dialog = await openAdd();
      await userEvent.upload(within(dialog).getByLabelText('Thumbnail image'), pngFile());
      await userEvent.click(await within(dialog).findByRole('button', { name: 'Remove thumbnail' }));
      expect(within(dialog).queryByAltText('Thumbnail preview')).not.toBeInTheDocument();
    });

    it('refuses a file that is not an image, and one that is too large, with a clear message', async () => {
      mockFetch({ ...me, ...list() });
      renderApp('/admin', boss);
      const dialog = await openAdd();
      const input = within(dialog).getByLabelText('Thumbnail image');
      await userEvent.upload(input, new File(['hello'], 'notes.txt', { type: 'text/plain' }), { applyAccept: false });
      expect(await within(dialog).findByText(/PNG, JPEG or WebP/)).toBeInTheDocument();
      await userEvent.upload(input, new File([new Uint8Array(400_000)], 'big.png', { type: 'image/png' }));
      expect(await within(dialog).findByText(/under 300 KB/)).toBeInTheDocument();
      expect(within(dialog).queryByAltText('Thumbnail preview')).not.toBeInTheDocument();
    });

    it('shows each server problem next to its own box', async () => {
      mockFetch({
        ...me,
        ...list(),
        'POST /api/events': () => ({
          status: 400,
          body: {
            error: 'Please fix the highlighted fields',
            fields: { 'venue.pincode': 'Enter a 6-digit pincode', 'sections.0.pricePaise': 'Price cannot be negative', 'sections.0.groupPrices.0.totalPaise': 'A group price cannot be more than buying those tickets one by one', name: 'Name is required' },
          },
        }),
      });
      renderApp('/admin', boss);
      const dialog = await openAdd();
      const first = within(dialog).getByRole('group', { name: 'Section 1' });
      await userEvent.click(within(first).getByRole('button', { name: 'Add group price' }));
      await userEvent.click(within(dialog).getByRole('button', { name: 'Add event' }));
      expect(await within(dialog).findByText('Enter a 6-digit pincode')).toBeInTheDocument();
      expect(within(dialog).getByLabelText('Pincode')).toHaveAccessibleDescription('Enter a 6-digit pincode');
      expect(within(first).getByLabelText('Price per ticket (₹)')).toHaveAccessibleDescription('Price cannot be negative');
      expect(within(first).getByLabelText('Total for the group (₹)')).toHaveAccessibleDescription(/cannot be more than/);
      expect(within(dialog).getByLabelText('Name')).toHaveAccessibleDescription('Name is required');
    });
  });

  it('lists a server message that has no box of its own instead of leaving the form looking fine', async () => {
    mockFetch({
      ...me,
      ...list(),
      'POST /api/events': () => ({ status: 400, body: { error: 'Please fix the highlighted fields', fields: { pricePaise: 'Price is required', seatsAvailable: 'Seats are required' } } }),
    });
    renderApp('/admin', boss);
    const dialog = await openAdd();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add event' }));
    expect(await within(dialog).findByText('pricePaise: Price is required')).toBeInTheDocument();
    expect(within(dialog).getByText('seatsAvailable: Seats are required')).toBeInTheDocument();
  });

  it('shows what a group price comes to for each ticket and what it saves, so nobody has to do the sum', async () => {
    mockFetch({ ...me, ...list() });
    renderApp('/admin', boss);
    const dialog = await openAdd();
    const first = within(dialog).getByRole('group', { name: 'Section 1' });
    await userEvent.type(within(first).getByLabelText('Price per ticket (₹)'), '300');
    await userEvent.click(within(first).getByRole('button', { name: 'Add group price' }));
    await userEvent.type(within(first).getByLabelText('Tickets in the group'), '2');
    await userEvent.type(within(first).getByLabelText('Total for the group (₹)'), '570');
    expect(within(first).getByText('₹285 each, saves ₹30')).toBeInTheDocument();
  });

  it('shows the thumbnail button as a button with a clear label', async () => {
    mockFetch({ ...me, ...list() });
    renderApp('/admin', boss);
    const dialog = await openAdd();
    expect(within(dialog).getByText('Add thumbnail')).toBeVisible();
    await userEvent.upload(within(dialog).getByLabelText('Thumbnail image'), pngFile());
    expect(await within(dialog).findByText('Change picture')).toBeInTheDocument();
  });

  describe('editing an event', () => {
    const existing = () =>
      makeEvent({
        id: 1,
        name: 'Rock Night',
        sections: [makeSection({ id: 31, name: 'Corner A', seatsAvailable: 40, pricePaise: 150_000, groupPrices: [{ tickets: 3, totalPaise: 330_000 }] })],
      });

    it('fills in the saved values, never shows seats or the code, and keeps section names fixed', async () => {
      mockFetch({ ...me, ...list(existing()) });
      renderApp('/admin', boss);
      await userEvent.click(await screen.findByRole('button', { name: 'Edit Rock Night' }));
      const dialog = screen.getByRole('dialog', { name: 'Edit event' });
      expect(within(dialog).getByLabelText('Name')).toHaveValue('Rock Night');
      expect(within(dialog).getByLabelText('Venue name')).toHaveValue('City Arena');
      expect(within(dialog).getByLabelText('Pincode')).toHaveValue('560001');
      expect(within(dialog).getByLabelText('State')).toHaveValue('Karnataka');
      const section = within(dialog).getByRole('group', { name: 'Corner A' });
      expect(within(section).getByLabelText('Price per ticket (₹)')).toHaveValue(1500);
      expect(within(section).getByLabelText('Tickets in the group')).toHaveValue(3);
      expect(within(section).getByLabelText('Total for the group (₹)')).toHaveValue(3300);
      expect(within(dialog).queryByLabelText('Seats')).not.toBeInTheDocument();
      expect(within(dialog).queryByLabelText('Section name')).not.toBeInTheDocument();
      expect(within(dialog).queryByLabelText(/event code/i)).not.toBeInTheDocument();
    });

    it('sends the changed details, venue and section prices, and no seats or code', async () => {
      let sent: any;
      mockFetch({
        ...me,
        ...list(existing()),
        'PUT /api/events/1': (body) => ((sent = body), { body: { event: makeEvent({ id: 1, name: body.name }) } }),
      });
      renderApp('/admin', boss);
      await userEvent.click(await screen.findByRole('button', { name: 'Edit Rock Night' }));
      const dialog = screen.getByRole('dialog', { name: 'Edit event' });
      await userEvent.clear(within(dialog).getByLabelText('Name'));
      await userEvent.type(within(dialog).getByLabelText('Name'), 'Rock Night II');
      const section = within(dialog).getByRole('group', { name: 'Corner A' });
      await userEvent.clear(within(section).getByLabelText('Price per ticket (₹)'));
      await userEvent.type(within(section).getByLabelText('Price per ticket (₹)'), '1600');
      await userEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));
      expect(await screen.findByText('Rock Night II')).toBeInTheDocument();
      expect(sent.name).toBe('Rock Night II');
      expect(sent.venue).toMatchObject({ name: 'City Arena', city: 'Bengaluru', pincode: '560001' });
      expect(sent.sections).toEqual([{ id: 31, pricePaise: 160_000, groupPrices: [{ tickets: 3, totalPaise: 330_000 }] }]);
      expect(sent).not.toHaveProperty('code');
      expect(sent).not.toHaveProperty('seatsAvailable');
      expect(sent).not.toHaveProperty('thumbnail');
    });

    it('removes the saved thumbnail by sending null', async () => {
      let sent: any;
      mockFetch({
        ...me,
        ...list(makeEvent({ id: 1, name: 'Rock Night', thumbnailUrl: '/api/events/1/thumbnail?v=2' })),
        'PUT /api/events/1': (body) => ((sent = body), { body: { event: makeEvent({ id: 1 }) } }),
      });
      renderApp('/admin', boss);
      await userEvent.click(await screen.findByRole('button', { name: 'Edit Rock Night' }));
      const dialog = screen.getByRole('dialog', { name: 'Edit event' });
      expect(within(dialog).getByAltText('Thumbnail preview').getAttribute('src')).toMatch(/thumbnail\?v=2$/);
      await userEvent.click(within(dialog).getByRole('button', { name: 'Remove thumbnail' }));
      await userEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));
      await waitFor(() => expect(sent).toBeDefined());
      expect(sent.thumbnail).toBeNull();
    });
  });

  it('adds seats to the chosen section and shows the new total', async () => {
    let sent: any;
    const event = makeEvent({ id: 1, name: 'Rock Night', sections: [makeSection({ id: 31, name: 'Corner A', seatsAvailable: 10 }), makeSection({ id: 32, name: 'Corner B', seatsAvailable: 20 })] });
    mockFetch({
      ...me,
      ...list(event),
      'POST /api/events/1/add-seats': (body) => {
        sent = body;
        return { body: { event: makeEvent({ id: 1, name: 'Rock Night', sections: [makeSection({ id: 31, name: 'Corner A', seatsAvailable: 10 }), makeSection({ id: 32, name: 'Corner B', seatsAvailable: 20 + body.seats })] }) } };
      },
    });
    renderApp('/admin', boss);
    await userEvent.click(await screen.findByRole('button', { name: 'Add seats to Rock Night' }));
    const dialog = screen.getByRole('dialog', { name: 'Add seats' });
    await userEvent.selectOptions(within(dialog).getByLabelText('Section'), 'Corner B');
    await userEvent.type(within(dialog).getByLabelText('Seats to add'), '50');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add seats' }));
    expect(await screen.findByText('80 seats')).toBeInTheDocument();
    expect(sent).toEqual({ sectionId: 32, seats: 50 });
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
    expect(screen.getByText('TP-00001-ABC')).toBeInTheDocument();
  });
});
