import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { adminToken, buildTestApp, eventBody, sectionBody, userToken, type TestApp } from './helpers/test-app.js';

/** One booking can hold seats from several layers: the server makes one booking line per layer, all or nothing. */
describe('booking seats across layers', () => {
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

  const layers = () => ['Standard', 'Prime', 'Recliner'].map((name, i) => sectionBody({ name, seats: 50, pricePaise: 25_000 + i * 15_000 }));
  const makeMovie = async () => (await request(t.app).post('/api/events').set(bearer(admin)).send(eventBody({ category: 'movie', screen: 1, sections: layers() }))).body.event as { id: number; sections: { id: number }[] };
  const book = (id: number, body: object, token = asha) => request(t.app).post(`/api/events/${id}/book`).set(bearer(token)).send(body);
  const left = async (id: number) => (await request(t.app).get('/api/events/search').set(bearer(asha))).body.events.find((e: { id: number }) => e.id === id).sections.map((s: { seatsAvailable: number }) => s.seatsAvailable);

  it('books seats from two layers in one request, one booking line per layer', async () => {
    const e = await makeMovie();
    const res = await book(e.id, { seats: ['A1', 'A2', 'F3'] });
    expect(res.status).toBe(201);
    expect(res.body.bookings).toHaveLength(2);
    const [std, prime] = res.body.bookings;
    expect(std).toMatchObject({ tickets: 2, seats: ['A1', 'A2'], totalPaise: 50_000, section: { name: 'Standard' } });
    expect(prime).toMatchObject({ tickets: 1, seats: ['F3'], totalPaise: 40_000, section: { name: 'Prime' } });
    expect(res.body.booking.id).toBe(std.id);
    expect(await left(e.id)).toEqual([48, 49, 50]);
  });

  it('works with seats from one layer, and from all three', async () => {
    const e = await makeMovie();
    expect((await book(e.id, { seats: ['K1'] })).body.bookings).toHaveLength(1);
    expect((await book(e.id, { seats: ['A9', 'F9', 'K9'] })).body.bookings).toHaveLength(3);
  });

  it('is all or nothing: a taken seat in one layer cancels the whole booking', async () => {
    const e = await makeMovie();
    await book(e.id, { seats: ['F3'] }, ravi);
    const res = await book(e.id, { seats: ['A1', 'F3'] });
    expect(res.status).toBe(409);
    expect(res.body.error).toContain('F3');
    expect(await left(e.id)).toEqual([50, 49, 50]);
    const seatMap = await request(t.app).get(`/api/events/${e.id}/seats`).set(bearer(asha));
    expect(seatMap.body.seatMap.taken).toEqual(['F3']);
  });

  it('cancelling a line frees only its seats', async () => {
    const e = await makeMovie();
    const res = await book(e.id, { seats: ['A1', 'F3'] });
    await request(t.app).post(`/api/bookings/${res.body.bookings[1].id}/cancel`).set(bearer(asha));
    const map = await request(t.app).get(`/api/events/${e.id}/seats`).set(bearer(asha));
    expect(map.body.seatMap.taken).toEqual(['A1']);
  });

  it('refuses duplicates, bad names and an empty list', async () => {
    const e = await makeMovie();
    expect((await book(e.id, { seats: ['A1', 'A1'] })).status).toBe(400);
    expect((await book(e.id, { seats: ['P9'] })).status).toBe(400);
    const empty = await book(e.id, { seats: [] });
    expect(empty.status).toBe(400);
  });

  it('needs a section for events that are not movies, and still accepts the one-layer form', async () => {
    const plain = (await request(t.app).post('/api/events').set(bearer(admin)).send(eventBody())).body.event;
    expect((await book(plain.id, { seats: ['A1'] })).status).toBe(400);
    const e = await makeMovie();
    expect((await book(e.id, { sectionId: e.sections[0]!.id, tickets: 1, seats: ['A5'] })).status).toBe(201);
  });
});
