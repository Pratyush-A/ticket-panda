import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { adminToken, buildTestApp, eventBody, sectionBody, userToken, type TestApp } from './helpers/test-app.js';

interface Made {
  id: number;
  screen: number | null;
  sections: { id: number; name: string; seatsAvailable: number }[];
}

/** A movie runs on one of three screens. Each screen has three layers of 50 seats. */
describe('movies', () => {
  let t: TestApp;
  let admin: string;
  let asha: string;
  let ravi: string;
  const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

  beforeEach(async () => {
    if (t) await t.close();
    t = await buildTestApp();
    admin = await adminToken(t);
    asha = await userToken(t, '919876500001');
    ravi = await userToken(t, '919876500002');
  });
  afterAll(() => t.close());

  const layers = (overrides: Record<string, unknown>[] = []) =>
    ['Standard', 'Prime', 'Recliner'].map((name, i) => sectionBody({ name, seats: 50, pricePaise: 25_000 + i * 15_000, ...overrides[i] }));
  const movieBody = (overrides: Record<string, unknown> = {}) => eventBody({ name: 'Dune: Final Frontier', category: 'movie', screen: 2, sections: layers(), ...overrides });
  const create = (body: object, token = admin) => request(t.app).post('/api/events').set(bearer(token)).send(body);
  const makeMovie = async (overrides: Record<string, unknown> = {}): Promise<Made> => (await create(movieBody(overrides))).body.event;
  const book = (id: number, body: object, token = asha) => request(t.app).post(`/api/events/${id}/book`).set(bearer(token)).send(body);
  const seatMap = (id: number, token = asha) => request(t.app).get(`/api/events/${id}/seats`).set(bearer(token));

  describe('creating a movie', () => {
    it('makes three layers of 50 seats on the chosen screen', async () => {
      const res = await create(movieBody());
      expect(res.status).toBe(201);
      expect(res.body.event).toMatchObject({ category: 'movie', screen: 2 });
      expect(res.body.event.sections.map((s: { name: string; seatsAvailable: number }) => [s.name, s.seatsAvailable])).toEqual([['Standard', 50], ['Prime', 50], ['Recliner', 50]]);
      expect(res.body.event.seatsAvailable).toBe(150);
    });

    it.each([[0], [4], [1.5], [undefined]])('needs a screen from 1 to 3 (got %s)', async (screen) => {
      const res = await create(movieBody({ screen }));
      expect(res.status).toBe(400);
      expect(res.body.fields).toHaveProperty('screen');
    });

    it('needs exactly three layers', async () => {
      const res = await create(movieBody({ sections: layers().slice(0, 2) }));
      expect(res.status).toBe(400);
      expect(res.body.fields).toHaveProperty('sections');
    });

    it('needs 50 seats in every layer', async () => {
      const res = await create(movieBody({ sections: layers([{}, { seats: 49 }, {}]) }));
      expect(res.status).toBe(400);
      expect(res.body.fields).toHaveProperty('sections');
    });

    it('does not accept a screen for other kinds of event', async () => {
      const res = await create(eventBody({ screen: 1 }));
      expect(res.status).toBe(400);
      expect(res.body.fields).toHaveProperty('screen');
    });

    it('cannot get more seats, because a screen has a fixed 150', async () => {
      const e = await makeMovie();
      const res = await request(t.app).post(`/api/events/${e.id}/add-seats`).set(bearer(admin)).send({ sectionId: e.sections[0]!.id, seats: 5 });
      expect(res.status).toBe(409);
    });

    it('cannot be turned into another kind of event, or the other way round', async () => {
      const movie = await makeMovie();
      const plain = (await create(eventBody())).body.event as Made;
      expect((await request(t.app).put(`/api/events/${movie.id}`).set(bearer(admin)).send({ category: 'concert' })).status).toBe(409);
      expect((await request(t.app).put(`/api/events/${plain.id}`).set(bearer(admin)).send({ category: 'movie' })).status).toBe(409);
    });

    it('can move to another screen', async () => {
      const movie = await makeMovie();
      const res = await request(t.app).put(`/api/events/${movie.id}`).set(bearer(admin)).send({ screen: 3 });
      expect(res.status).toBe(200);
      expect(res.body.event.screen).toBe(3);
    });
  });

  describe('GET /api/events/:id/seats', () => {
    it('answers 401 without a token', async () => {
      const e = await makeMovie();
      expect((await request(t.app).get(`/api/events/${e.id}/seats`)).status).toBe(401);
    });

    it('describes the screen and starts with nothing taken', async () => {
      const e = await makeMovie();
      const res = await seatMap(e.id);
      expect(res.status).toBe(200);
      expect(res.body.seatMap).toMatchObject({ screen: 2, taken: [] });
      expect(res.body.seatMap.layers).toEqual(e.sections.map((s) => ({ sectionId: s.id, name: s.name })));
    });

    it('lists taken seats after a booking and frees them after a cancellation', async () => {
      const e = await makeMovie();
      const booked = await book(e.id, { sectionId: e.sections[0]!.id, tickets: 2, seats: ['A1', 'A2'] });
      expect((await seatMap(e.id)).body.seatMap.taken).toEqual(['A1', 'A2']);
      await request(t.app).post(`/api/bookings/${booked.body.booking.id}/cancel`).set(bearer(asha));
      expect((await seatMap(e.id)).body.seatMap.taken).toEqual([]);
    });

    it('answers 404 for an event without a seat map', async () => {
      const plain = (await create(eventBody())).body.event as Made;
      expect((await seatMap(plain.id)).status).toBe(404);
    });
  });

  describe('booking seats', () => {
    it('stores the chosen seats and lowers only that layer', async () => {
      const e = await makeMovie();
      const res = await book(e.id, { sectionId: e.sections[1]!.id, tickets: 2, seats: ['F3', 'F4'] });
      expect(res.status).toBe(201);
      expect(res.body.booking).toMatchObject({ tickets: 2, seats: ['F3', 'F4'], totalPaise: 80_000 });
      const left = await t.db.query('SELECT seats_available FROM event_sections WHERE event_id = $1 ORDER BY position', [e.id]);
      expect(left.rows.map((r) => r.seats_available)).toEqual([50, 48, 50]);
    });

    it('needs exactly as many seats as tickets', async () => {
      const e = await makeMovie();
      const sectionId = e.sections[0]!.id;
      for (const body of [{ sectionId, tickets: 2 }, { sectionId, tickets: 2, seats: ['A1'] }, { sectionId, tickets: 1, seats: ['A1', 'A2'] }]) {
        const res = await book(e.id, body);
        expect(res.status).toBe(400);
        expect(res.body.message).toMatch(/seat/i);
      }
      expect((await t.db.query('SELECT seats_available FROM event_sections WHERE id = $1', [sectionId])).rows[0].seats_available).toBe(50);
    });

    it('only accepts seats that belong to the chosen layer', async () => {
      const e = await makeMovie();
      const res = await book(e.id, { sectionId: e.sections[0]!.id, tickets: 1, seats: ['F1'] });
      expect(res.status).toBe(400);
      expect(res.body.message).toContain('F1');
    });

    it.each([['A0'], ['A11'], ['P1'], ['a1'], ['A'], ['1A']])('rejects the seat name %s', async (seat) => {
      const e = await makeMovie();
      expect((await book(e.id, { sectionId: e.sections[0]!.id, tickets: 1, seats: [seat] })).status).toBe(400);
    });

    it('rejects the same seat twice in one booking', async () => {
      const e = await makeMovie();
      expect((await book(e.id, { sectionId: e.sections[0]!.id, tickets: 2, seats: ['A1', 'A1'] })).status).toBe(400);
    });

    it('answers 409 for a taken seat and changes nothing', async () => {
      const e = await makeMovie();
      const sectionId = e.sections[0]!.id;
      expect((await book(e.id, { sectionId, tickets: 1, seats: ['B5'] })).status).toBe(201);
      const res = await book(e.id, { sectionId, tickets: 2, seats: ['B4', 'B5'] }, ravi);
      expect(res.status).toBe(409);
      expect(res.body.message).toContain('B5');
      expect((await t.db.query('SELECT seats_available FROM event_sections WHERE id = $1', [sectionId])).rows[0].seats_available).toBe(49);
      expect((await seatMap(e.id)).body.seatMap.taken).toEqual(['B5']);
    });

    it('lets only one of two simultaneous bookers have a seat', async () => {
      const e = await makeMovie();
      const sectionId = e.sections[0]!.id;
      const results = await Promise.all([book(e.id, { sectionId, tickets: 1, seats: ['C7'] }, asha), book(e.id, { sectionId, tickets: 1, seats: ['C7'] }, ravi)]);
      expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
      expect((await t.db.query('SELECT seats_available FROM event_sections WHERE id = $1', [sectionId])).rows[0].seats_available).toBe(49);
    });

    it('frees the seats when the booking is cancelled, so someone else can take them', async () => {
      const e = await makeMovie();
      const sectionId = e.sections[0]!.id;
      const first = await book(e.id, { sectionId, tickets: 1, seats: ['D2'] });
      await request(t.app).post(`/api/bookings/${first.body.booking.id}/cancel`).set(bearer(asha));
      expect((await book(e.id, { sectionId, tickets: 1, seats: ['D2'] }, ravi)).status).toBe(201);
    });

    it('shows the seats in my bookings, also after a cancellation', async () => {
      const e = await makeMovie();
      const first = await book(e.id, { sectionId: e.sections[2]!.id, tickets: 2, seats: ['K1', 'K2'] });
      await request(t.app).post(`/api/bookings/${first.body.booking.id}/cancel`).set(bearer(asha));
      const mine = await request(t.app).get('/api/bookings/me').set(bearer(asha));
      expect(mine.body.bookings[0]).toMatchObject({ status: 'cancelled', seats: ['K1', 'K2'] });
    });

    it('does not take seats for other kinds of event', async () => {
      const plain = (await create(eventBody())).body.event as Made;
      expect((await book(plain.id, { sectionId: plain.sections[0]!.id, tickets: 1, seats: ['A1'] })).status).toBe(400);
    });
  });
});
