import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { adminToken, buildTestApp, daysFromNow, eventBody, sectionBody, userToken, type TestApp } from './helpers/test-app.js';

interface Made {
  id: number;
  sections: { id: number; name: string }[];
}

describe('bookings', () => {
  let t: TestApp;
  let admin: string;
  let asha: string;
  const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

  beforeEach(async () => {
    if (t) await t.close();
    t = await buildTestApp();
    admin = await adminToken(t);
    asha = await userToken(t, 'asha');
  });
  afterAll(() => t.close());

  const createEvent = async (overrides: Record<string, unknown> = {}): Promise<Made> => {
    const res = await request(t.app).post('/api/events').set(bearer(admin)).send(eventBody(overrides));
    return res.body.event;
  };
  /** An event with one section, for tests that do not care about sections. */
  const simple = (section: Record<string, unknown> = {}, event: Record<string, unknown> = {}) => createEvent({ sections: [sectionBody(section)], ...event });
  const book = (eventId: number | string, body: unknown, token = asha) => request(t.app).post(`/api/events/${eventId}/book`).set(bearer(token)).send(body as object);
  const cancel = (bookingId: number | string, token = asha) => request(t.app).post(`/api/bookings/${bookingId}/cancel`).set(bearer(token));
  const seatsOf = async (sectionId: number) => (await t.db.query('SELECT seats_available FROM event_sections WHERE id = $1', [sectionId])).rows[0].seats_available as number;
  const startEvent = (eventId: number) => t.db.query(`UPDATE events SET starts_at = now() - interval '1 hour' WHERE id = $1`, [eventId]);

  describe('POST /api/events/:id/book', () => {
    it('answers 401 without a token', async () => {
      const e = await simple();
      expect((await request(t.app).post(`/api/events/${e.id}/book`).send({ sectionId: e.sections[0]!.id, tickets: 1 })).status).toBe(401);
    });

    it('books tickets in a section, lowers that section\'s seats and stores the whole record', async () => {
      const e = await simple({ pricePaise: 50_000, seats: 10 });
      const sectionId = e.sections[0]!.id;
      const res = await book(e.id, { sectionId, tickets: 2 });
      expect(res.status).toBe(201);
      expect(res.body.booking).toMatchObject({ eventId: e.id, tickets: 2, pricePaise: 50_000, totalPaise: 100_000, status: 'confirmed', section: { id: sectionId, name: 'General' } });
      expect(await seatsOf(sectionId)).toBe(8);
      const { rows } = await t.db.query('SELECT user_id, section_id FROM bookings WHERE id = $1', [res.body.booking.id]);
      expect(rows[0]).toMatchObject({ section_id: sectionId });
      expect(rows[0].user_id).toBeGreaterThan(0);
    });

    it.each([[0], [-2], [1.5], ['2'], [null], [undefined]])('rejects %s tickets and leaves seats alone', async (tickets) => {
      const e = await simple({ seats: 10 });
      const res = await book(e.id, { sectionId: e.sections[0]!.id, tickets });
      expect(res.status).toBe(400);
      expect(res.body.fields).toHaveProperty('tickets');
      expect(await seatsOf(e.sections[0]!.id)).toBe(10);
    });

    it.each([[undefined], [null], ['A'], [0], [1.5]])('rejects a missing or bad section (%s)', async (sectionId) => {
      const e = await simple();
      const res = await book(e.id, { sectionId, tickets: 1 });
      expect(res.status).toBe(400);
      expect(res.body.fields).toHaveProperty('sectionId');
    });

    it('answers 404 for a section that does not exist, or belongs to another event', async () => {
      const a = await simple();
      const b = await simple();
      expect((await book(a.id, { sectionId: 99_999, tickets: 1 })).status).toBe(404);
      const wrong = await book(a.id, { sectionId: b.sections[0]!.id, tickets: 1 });
      expect(wrong.status).toBe(404);
      expect(await seatsOf(b.sections[0]!.id)).toBe(100);
    });

    it('rejects more tickets than the section has left, says how many are left, and leaves seats alone', async () => {
      const e = await simple({ seats: 4 });
      const res = await book(e.id, { sectionId: e.sections[0]!.id, tickets: 5 });
      expect(res.status).toBe(409);
      expect(res.body.error).toMatch(/4/);
      expect(await seatsOf(e.sections[0]!.id)).toBe(4);
    });

    it('keeps sections apart: a full section is sold out while another still sells', async () => {
      const e = await createEvent({ sections: [sectionBody({ name: 'A', seats: 1 }), sectionBody({ name: 'B', seats: 5 })] });
      const [a, b] = e.sections;
      expect((await book(e.id, { sectionId: a!.id, tickets: 1 })).status).toBe(201);
      const soldOut = await book(e.id, { sectionId: a!.id, tickets: 1 });
      expect(soldOut.status).toBe(409);
      expect(soldOut.body.error).toMatch(/sold out/i);
      expect((await book(e.id, { sectionId: b!.id, tickets: 2 })).status).toBe(201);
      expect(await seatsOf(b!.id)).toBe(3);
    });

    it('refuses an event that has already started', async () => {
      const e = await simple({ seats: 10 });
      await startEvent(e.id);
      const res = await book(e.id, { sectionId: e.sections[0]!.id, tickets: 1 });
      expect(res.status).toBe(409);
      expect(res.body.error).toMatch(/started/i);
      expect(await seatsOf(e.sections[0]!.id)).toBe(10);
    });

    it('answers 404 for an unknown or non-numeric event', async () => {
      expect((await book(999, { sectionId: 1, tickets: 1 })).status).toBe(404);
      expect((await book('abc', { sectionId: 1, tickets: 1 })).status).toBe(404);
    });

    describe('group prices', () => {
      // A group price is the total for exactly that many tickets.
      const corners = () =>
        createEvent({
          sections: [
            sectionBody({ name: 'Corner A', pricePaise: 150_000, groupPrices: [{ tickets: 3, totalPaise: 330_000 }, { tickets: 6, totalPaise: 600_000 }] }),
            sectionBody({ name: 'Corner B', pricePaise: 100_000, groupPrices: [{ tickets: 3, totalPaise: 240_000 }] }),
          ],
        });

      it.each([
        [1, 150_000],
        [2, 300_000],
        [3, 330_000],
        [4, 480_000],
        [5, 630_000],
        [6, 600_000],
      ])('charges Corner A for %i tickets a total of %i paise', async (tickets, total) => {
        const e = await corners();
        const res = await book(e.id, { sectionId: e.sections[0]!.id, tickets });
        expect(res.status).toBe(201);
        expect(res.body.booking).toMatchObject({ tickets, pricePaise: 150_000, totalPaise: total });
      });

      it('prices each corner on its own terms for the same group size', async () => {
        const e = await corners();
        const a = await book(e.id, { sectionId: e.sections[0]!.id, tickets: 3 });
        const b = await book(e.id, { sectionId: e.sections[1]!.id, tickets: 3 });
        expect(a.body.booking.totalPaise).toBe(330_000);
        expect(b.body.booking.totalPaise).toBe(240_000);
      });

      it('charges the cheapest way to make up a booking from groups and single tickets', async () => {
        // 1 ticket 300, 2 for 570, 3 for 850, 4 for 1,140 (in rupees). Four tickets: 2 + 2 = 1,140, and so on.
        const e = await createEvent({
          sections: [sectionBody({ pricePaise: 30_000, groupPrices: [{ tickets: 2, totalPaise: 57_000 }, { tickets: 3, totalPaise: 85_000 }, { tickets: 4, totalPaise: 114_000 }] })],
        });
        const res = await book(e.id, { sectionId: e.sections[0]!.id, tickets: 4 });
        expect(res.body.booking.totalPaise).toBe(114_000);
      });

      it('shows the most tickets one booking can hold: the largest group size, or no limit without group prices', async () => {
        const e = await corners();
        expect(e.sections[0]).toMatchObject({ maxPerBooking: 6 });
        expect(e.sections[1]).toMatchObject({ maxPerBooking: 3 });
        expect((await simple()).sections[0]).toMatchObject({ maxPerBooking: null });
      });

      it('allows exactly the largest group size in one booking', async () => {
        const e = await corners();
        expect((await book(e.id, { sectionId: e.sections[1]!.id, tickets: 3 })).status).toBe(201);
      });

      it('refuses more tickets than the largest group size in one booking, takes no seats, and says to book again', async () => {
        const e = await corners();
        const sectionId = e.sections[1]!.id;
        const before = await seatsOf(sectionId);
        const res = await book(e.id, { sectionId, tickets: 4 });
        expect(res.status).toBe(409);
        expect(res.body.error).toBe('You can book at most 3 tickets of Corner B at a time. Please make a second booking for more tickets.');
        expect(await seatsOf(sectionId)).toBe(before);
        expect((await t.db.query('SELECT count(*)::int AS n FROM bookings')).rows[0].n).toBe(0);
      });

      it('charges a section with no group prices the single-ticket price for any group size', async () => {
        const e = await simple({ pricePaise: 70_000 });
        const res = await book(e.id, { sectionId: e.sections[0]!.id, tickets: 8 });
        expect(res.body.booking).toMatchObject({ pricePaise: 70_000, totalPaise: 560_000 });
      });

      it('keeps the price at the time of booking when prices change later', async () => {
        const e = await corners();
        const sectionId = e.sections[0]!.id;
        const { body } = await book(e.id, { sectionId, tickets: 3 });
        await request(t.app).put(`/api/events/${e.id}`).set(bearer(admin)).send({ sections: [{ id: sectionId, pricePaise: 900_000, groupPrices: [] }] });
        const mine = await request(t.app).get('/api/bookings/me').set(bearer(asha));
        expect(mine.body.bookings[0]).toMatchObject({ id: body.booking.id, totalPaise: 330_000 });
      });
    });

    it('lets exactly one of many simultaneous bookers take the last seat of a section', async () => {
      const e = await simple({ seats: 1 });
      const tokens = await Promise.all(Array.from({ length: 8 }, (_, i) => userToken(t, `racer${i}`)));
      const results = await Promise.all(tokens.map((token) => book(e.id, { sectionId: e.sections[0]!.id, tickets: 1 }, token)));
      expect(results.filter((r) => r.status === 201)).toHaveLength(1);
      expect(results.filter((r) => r.status === 409)).toHaveLength(7);
      expect(await seatsOf(e.sections[0]!.id)).toBe(0);
      expect((await t.db.query('SELECT count(*)::int AS n FROM bookings')).rows[0].n).toBe(1);
    });

    it('never sells more seats than a section has when many book at once', async () => {
      const e = await simple({ seats: 5 });
      const tokens = await Promise.all(Array.from({ length: 8 }, (_, i) => userToken(t, `buyer${i}`)));
      const results = await Promise.all(tokens.map((token) => book(e.id, { sectionId: e.sections[0]!.id, tickets: 1 }, token)));
      expect(results.filter((r) => r.status === 201)).toHaveLength(5);
      expect(await seatsOf(e.sections[0]!.id)).toBe(0);
    });
  });

  describe('GET /api/bookings/me', () => {
    it('answers 401 without a token', async () => {
      expect((await request(t.app).get('/api/bookings/me')).status).toBe(401);
    });

    it("lists only the caller's bookings, newest first, with event, place, section and canCancel", async () => {
      const first = await simple({}, { name: 'First Show' });
      const second = await simple({ name: 'Floor' }, { name: 'Second Show' });
      const ben = await userToken(t, 'ben');
      await book(first.id, { sectionId: first.sections[0]!.id, tickets: 1 });
      await book(second.id, { sectionId: second.sections[0]!.id, tickets: 2 });
      await book(first.id, { sectionId: first.sections[0]!.id, tickets: 1 }, ben);
      const res = await request(t.app).get('/api/bookings/me').set(bearer(asha));
      expect(res.status).toBe(200);
      expect(res.body.bookings).toHaveLength(2);
      expect(res.body.bookings[0].event).toMatchObject({ id: second.id, name: 'Second Show', venue: 'City Arena', city: 'Bengaluru', state: 'Karnataka' });
      expect(res.body.bookings[0].section).toMatchObject({ name: 'Floor' });
      expect(res.body.bookings.every((b: { canCancel: boolean }) => b.canCancel)).toBe(true);
    });

    it('sets canCancel to false once cancelled or once the event has started', async () => {
      const a = await simple();
      const b = await simple();
      const bookingA = (await book(a.id, { sectionId: a.sections[0]!.id, tickets: 1 })).body.booking.id;
      await book(b.id, { sectionId: b.sections[0]!.id, tickets: 1 });
      await cancel(bookingA);
      await startEvent(b.id);
      const res = await request(t.app).get('/api/bookings/me').set(bearer(asha));
      expect(res.body.bookings.map((x: { canCancel: boolean }) => x.canCancel)).toEqual([false, false]);
    });
  });

  describe('POST /api/bookings/:id/cancel', () => {
    it('answers 401 without a token', async () => {
      expect((await request(t.app).post('/api/bookings/1/cancel')).status).toBe(401);
    });

    it('cancels your booking and returns its tickets to the same section', async () => {
      const e = await createEvent({ sections: [sectionBody({ name: 'A', seats: 10 }), sectionBody({ name: 'B', seats: 10 })] });
      const [a, b] = e.sections;
      const { body } = await book(e.id, { sectionId: b!.id, tickets: 4 });
      expect(await seatsOf(b!.id)).toBe(6);
      const res = await cancel(body.booking.id);
      expect(res.status).toBe(200);
      expect(res.body.booking.status).toBe('cancelled');
      expect(await seatsOf(b!.id)).toBe(10);
      expect(await seatsOf(a!.id)).toBe(10);
    });

    it("answers 404 for someone else's booking and changes nothing", async () => {
      const e = await simple({ seats: 10 });
      const { body } = await book(e.id, { sectionId: e.sections[0]!.id, tickets: 2 });
      const ben = await userToken(t, 'ben');
      expect((await cancel(body.booking.id, ben)).status).toBe(404);
      expect(await seatsOf(e.sections[0]!.id)).toBe(8);
      const row = await t.db.query('SELECT status FROM bookings WHERE id = $1', [body.booking.id]);
      expect(row.rows[0].status).toBe('confirmed');
    });

    it('refuses to cancel twice and returns the seats only once', async () => {
      const e = await simple({ seats: 10 });
      const { body } = await book(e.id, { sectionId: e.sections[0]!.id, tickets: 3 });
      expect((await cancel(body.booking.id)).status).toBe(200);
      const again = await cancel(body.booking.id);
      expect(again.status).toBe(409);
      expect(again.body.error).toMatch(/already/i);
      expect(await seatsOf(e.sections[0]!.id)).toBe(10);
    });

    it('returns the seats only once when two cancels arrive at the same moment', async () => {
      const e = await simple({ seats: 10 });
      const { body } = await book(e.id, { sectionId: e.sections[0]!.id, tickets: 3 });
      const results = await Promise.all([cancel(body.booking.id), cancel(body.booking.id), cancel(body.booking.id)]);
      expect(results.filter((r) => r.status === 200)).toHaveLength(1);
      expect(results.filter((r) => r.status === 409)).toHaveLength(2);
      expect(await seatsOf(e.sections[0]!.id)).toBe(10);
    });

    it('refuses to cancel once the event has started', async () => {
      const e = await simple({ seats: 10 });
      const { body } = await book(e.id, { sectionId: e.sections[0]!.id, tickets: 2 });
      await startEvent(e.id);
      const res = await cancel(body.booking.id);
      expect(res.status).toBe(409);
      expect(res.body.error).toMatch(/started/i);
      expect(await seatsOf(e.sections[0]!.id)).toBe(8);
    });

    it('answers 404 for an unknown or non-numeric booking', async () => {
      expect((await cancel(999)).status).toBe(404);
      expect((await cancel('abc')).status).toBe(404);
    });
  });

  describe('deleting an event that has bookings', () => {
    it('is rejected, even after the booking was cancelled, so history is kept', async () => {
      const e = await simple();
      const { body } = await book(e.id, { sectionId: e.sections[0]!.id, tickets: 1 });
      const blocked = await request(t.app).delete(`/api/events/${e.id}`).set(bearer(admin));
      expect(blocked.status).toBe(409);
      expect(blocked.body.error).toMatch(/booking/i);
      await cancel(body.booking.id);
      expect((await request(t.app).delete(`/api/events/${e.id}`).set(bearer(admin))).status).toBe(409);
      expect((await request(t.app).get('/api/events').set(bearer(asha))).body.events).toHaveLength(1);
    });

    it('still works for an event nobody booked', async () => {
      const e = await simple({}, { startsAt: daysFromNow(3) });
      expect((await request(t.app).delete(`/api/events/${e.id}`).set(bearer(admin))).status).toBe(204);
    });
  });
});
