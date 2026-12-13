import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { adminToken, buildTestApp, daysFromNow, eventBody, userToken, type TestApp } from './helpers/test-app.js';

describe('bookings', () => {
  let t: TestApp;
  let admin: string;
  let asha: string;
  const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

  beforeEach(async () => {
    if (t) await t.close();
    t = await buildTestApp();
    admin = await adminToken(t);
    asha = await userToken(t, 'asha@example.com');
  });
  afterAll(() => t.close());

  const createEvent = async (overrides: Record<string, unknown> = {}): Promise<number> => {
    const res = await request(t.app).post('/api/events').set(bearer(admin)).send(eventBody(overrides));
    return res.body.event.id;
  };
  const book = (eventId: number | string, body: unknown, token = asha) =>
    request(t.app).post(`/api/events/${eventId}/book`).set(bearer(token)).send(body as object);
  const cancel = (bookingId: number | string, token = asha) =>
    request(t.app).post(`/api/bookings/${bookingId}/cancel`).set(bearer(token));
  const seatsOf = async (eventId: number) =>
    (await t.db.query('SELECT seats_available FROM events WHERE id = $1', [eventId])).rows[0].seats_available as number;
  const startEvent = (eventId: number) => t.db.query(`UPDATE events SET starts_at = now() - interval '1 hour' WHERE id = $1`, [eventId]);

  describe('POST /api/events/:id/book', () => {
    it('answers 401 without a token', async () => {
      const id = await createEvent();
      expect((await request(t.app).post(`/api/events/${id}/book`).send({ tickets: 1 })).status).toBe(401);
    });

    it('books tickets, lowers the seats and stores the whole record', async () => {
      const id = await createEvent({ pricePaise: 50_000, seatsAvailable: 10 });
      const res = await book(id, { tickets: 3 });
      expect(res.status).toBe(201);
      expect(res.body.booking).toMatchObject({ eventId: id, tickets: 3, pricePaise: 50_000, totalPaise: 150_000, status: 'confirmed' });
      expect(res.body.booking.bookedAt).toEqual(expect.any(String));
      expect(await seatsOf(id)).toBe(7);
      const { rows } = await t.db.query('SELECT user_id FROM bookings WHERE id = $1', [res.body.booking.id]);
      expect(rows[0].user_id).toBeGreaterThan(0);
    });

    it.each([[0], [-2], [1.5], ['2'], [null], [undefined]])('rejects %s tickets and leaves seats alone', async (tickets) => {
      const id = await createEvent({ seatsAvailable: 10 });
      const res = await book(id, { tickets });
      expect(res.status).toBe(400);
      expect(res.body.fields).toHaveProperty('tickets');
      expect(await seatsOf(id)).toBe(10);
    });

    it('rejects more tickets than seats left, leaves seats alone, and says how many are left', async () => {
      const id = await createEvent({ seatsAvailable: 4 });
      const res = await book(id, { tickets: 5 });
      expect(res.status).toBe(409);
      expect(res.body.error).toMatch(/4/);
      expect(await seatsOf(id)).toBe(4);
    });

    it('lets someone take exactly the last seats, then reports sold out', async () => {
      const id = await createEvent({ seatsAvailable: 2 });
      expect((await book(id, { tickets: 2 })).status).toBe(201);
      expect(await seatsOf(id)).toBe(0);
      const again = await book(id, { tickets: 1 });
      expect(again.status).toBe(409);
      expect(again.body.error).toMatch(/sold out/i);
    });

    it('refuses an event that has already started', async () => {
      const id = await createEvent({ seatsAvailable: 10 });
      await startEvent(id);
      const res = await book(id, { tickets: 1 });
      expect(res.status).toBe(409);
      expect(res.body.error).toMatch(/started/i);
      expect(await seatsOf(id)).toBe(10);
    });

    it('answers 404 for an unknown or non-numeric event', async () => {
      expect((await book(999, { tickets: 1 })).status).toBe(404);
      expect((await book('abc', { tickets: 1 })).status).toBe(404);
    });

    it('keeps the price at the time of booking when the event price changes later', async () => {
      const id = await createEvent({ pricePaise: 50_000 });
      const { body } = await book(id, { tickets: 2 });
      await request(t.app).put(`/api/events/${id}`).set(bearer(admin)).send({ pricePaise: 90_000 });
      const mine = await request(t.app).get('/api/bookings/me').set(bearer(asha));
      expect(mine.body.bookings[0]).toMatchObject({ id: body.booking.id, pricePaise: 50_000, totalPaise: 100_000 });
    });

    it('lets exactly one of many simultaneous bookers take the last seat', async () => {
      const id = await createEvent({ seatsAvailable: 1 });
      const tokens = await Promise.all(Array.from({ length: 8 }, (_, i) => userToken(t, `racer${i}@example.com`)));
      const results = await Promise.all(tokens.map((token) => book(id, { tickets: 1 }, token)));
      expect(results.filter((r) => r.status === 201)).toHaveLength(1);
      expect(results.filter((r) => r.status === 409)).toHaveLength(7);
      expect(await seatsOf(id)).toBe(0);
      expect((await t.db.query('SELECT count(*)::int AS n FROM bookings')).rows[0].n).toBe(1);
    });

    it('never sells more seats than exist when many book at once', async () => {
      const id = await createEvent({ seatsAvailable: 5 });
      const tokens = await Promise.all(Array.from({ length: 8 }, (_, i) => userToken(t, `buyer${i}@example.com`)));
      const results = await Promise.all(tokens.map((token) => book(id, { tickets: 1 }, token)));
      expect(results.filter((r) => r.status === 201)).toHaveLength(5);
      expect(await seatsOf(id)).toBe(0);
    });
  });

  describe('GET /api/bookings/me', () => {
    it('answers 401 without a token', async () => {
      expect((await request(t.app).get('/api/bookings/me')).status).toBe(401);
    });

    it("lists only the caller's bookings, newest first, with event details and canCancel", async () => {
      const first = await createEvent({ code: 'E1', name: 'First Show' });
      const second = await createEvent({ code: 'E2', name: 'Second Show' });
      const ben = await userToken(t, 'ben@example.com');
      await book(first, { tickets: 1 });
      await book(second, { tickets: 2 });
      await book(first, { tickets: 1 }, ben);
      const res = await request(t.app).get('/api/bookings/me').set(bearer(asha));
      expect(res.status).toBe(200);
      expect(res.body.bookings).toHaveLength(2);
      expect(res.body.bookings[0].event).toMatchObject({ id: second, name: 'Second Show', code: 'E2' });
      expect(res.body.bookings.every((b: { canCancel: boolean }) => b.canCancel)).toBe(true);
    });

    it('sets canCancel to false once cancelled or once the event has started', async () => {
      const a = await createEvent({ code: 'A' });
      const b = await createEvent({ code: 'B' });
      const bookingA = (await book(a, { tickets: 1 })).body.booking.id;
      await book(b, { tickets: 1 });
      await cancel(bookingA);
      await startEvent(b);
      const res = await request(t.app).get('/api/bookings/me').set(bearer(asha));
      expect(res.body.bookings.map((x: { canCancel: boolean }) => x.canCancel)).toEqual([false, false]);
    });
  });

  describe('POST /api/bookings/:id/cancel', () => {
    it('answers 401 without a token', async () => {
      expect((await request(t.app).post('/api/bookings/1/cancel')).status).toBe(401);
    });

    it('cancels your booking and returns its tickets to the seats', async () => {
      const id = await createEvent({ seatsAvailable: 10 });
      const { body } = await book(id, { tickets: 4 });
      expect(await seatsOf(id)).toBe(6);
      const res = await cancel(body.booking.id);
      expect(res.status).toBe(200);
      expect(res.body.booking.status).toBe('cancelled');
      expect(await seatsOf(id)).toBe(10);
    });

    it("answers 404 for someone else's booking and changes nothing", async () => {
      const id = await createEvent({ seatsAvailable: 10 });
      const { body } = await book(id, { tickets: 2 });
      const ben = await userToken(t, 'ben@example.com');
      expect((await cancel(body.booking.id, ben)).status).toBe(404);
      expect(await seatsOf(id)).toBe(8);
      const row = await t.db.query('SELECT status FROM bookings WHERE id = $1', [body.booking.id]);
      expect(row.rows[0].status).toBe('confirmed');
    });

    it('refuses to cancel twice and returns the seats only once', async () => {
      const id = await createEvent({ seatsAvailable: 10 });
      const { body } = await book(id, { tickets: 3 });
      expect((await cancel(body.booking.id)).status).toBe(200);
      const again = await cancel(body.booking.id);
      expect(again.status).toBe(409);
      expect(again.body.error).toMatch(/already/i);
      expect(await seatsOf(id)).toBe(10);
    });

    it('returns the seats only once when two cancels arrive at the same moment', async () => {
      const id = await createEvent({ seatsAvailable: 10 });
      const { body } = await book(id, { tickets: 3 });
      const results = await Promise.all([cancel(body.booking.id), cancel(body.booking.id), cancel(body.booking.id)]);
      expect(results.filter((r) => r.status === 200)).toHaveLength(1);
      expect(results.filter((r) => r.status === 409)).toHaveLength(2);
      expect(await seatsOf(id)).toBe(10);
    });

    it('refuses to cancel once the event has started', async () => {
      const id = await createEvent({ seatsAvailable: 10 });
      const { body } = await book(id, { tickets: 2 });
      await startEvent(id);
      const res = await cancel(body.booking.id);
      expect(res.status).toBe(409);
      expect(res.body.error).toMatch(/started/i);
      expect(await seatsOf(id)).toBe(8);
    });

    it('answers 404 for an unknown or non-numeric booking', async () => {
      expect((await cancel(999)).status).toBe(404);
      expect((await cancel('abc')).status).toBe(404);
    });
  });

  describe('deleting an event that has bookings', () => {
    it('is rejected, even after the booking was cancelled, so history is kept', async () => {
      const id = await createEvent();
      const { body } = await book(id, { tickets: 1 });
      const blocked = await request(t.app).delete(`/api/events/${id}`).set(bearer(admin));
      expect(blocked.status).toBe(409);
      expect(blocked.body.error).toMatch(/booking/i);
      await cancel(body.booking.id);
      expect((await request(t.app).delete(`/api/events/${id}`).set(bearer(admin))).status).toBe(409);
      expect((await request(t.app).get('/api/events').set(bearer(asha))).body.events).toHaveLength(1);
    });

    it('still works for an event nobody booked', async () => {
      const id = await createEvent({ startsAt: daysFromNow(3) });
      expect((await request(t.app).delete(`/api/events/${id}`).set(bearer(admin))).status).toBe(204);
    });
  });
});
