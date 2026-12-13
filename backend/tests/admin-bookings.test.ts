import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { adminToken, buildTestApp, eventBody, sectionBody, userToken, type TestApp } from './helpers/test-app.js';

describe('GET /api/bookings (admin: who booked my events)', () => {
  let t: TestApp;
  let admin: string;
  let asha: string;
  let ben: string;
  const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

  beforeEach(async () => {
    if (t) await t.close();
    t = await buildTestApp();
    admin = await adminToken(t);
    asha = await userToken(t, '919876500001');
    ben = await userToken(t, '919876500002');
  });
  afterAll(() => t.close());

  const createEvent = async (name: string, sections = [sectionBody({ name: 'Corner A', pricePaise: 100_000 }), sectionBody({ name: 'Corner B', pricePaise: 50_000 })]) =>
    (await request(t.app).post('/api/events').set(bearer(admin)).send(eventBody({ name, sections }))).body.event as { id: number; sections: { id: number }[] };
  const book = (e: { id: number; sections: { id: number }[] }, section: number, tickets: number, token: string) =>
    request(t.app).post(`/api/events/${e.id}/book`).set(bearer(token)).send({ sectionId: e.sections[section]!.id, tickets });
  const list = (token = admin) => request(t.app).get('/api/bookings').set(bearer(token));

  it('answers 401 without a token and 403 to a customer', async () => {
    expect((await request(t.app).get('/api/bookings')).status).toBe(401);
    expect((await list(asha)).status).toBe(403);
  });

  it('lists every customer\'s bookings, newest first, with the customer, the event and the section', async () => {
    const rock = await createEvent('Rock Night');
    const jazz = await createEvent('Jazz Evening');
    await book(rock, 0, 2, asha);
    await book(jazz, 1, 3, ben);
    const res = await list();
    expect(res.status).toBe(200);
    expect(res.body.bookings).toHaveLength(2);
    expect(res.body.bookings[0]).toMatchObject({
      tickets: 3,
      totalPaise: 150_000,
      status: 'confirmed',
      section: { name: 'Corner B' },
      event: { id: jazz.id, name: 'Jazz Evening', city: 'Bengaluru', state: 'Karnataka' },
      customer: { phone: '919876500002' },
    });
    expect(res.body.bookings[1]).toMatchObject({ tickets: 2, section: { name: 'Corner A' }, event: { name: 'Rock Night' }, customer: { phone: '919876500001' } });
    expect(res.body.bookings[0].event.code).toMatch(/^TP-\d{5}-[A-Z0-9]{3}$/);
  });

  it('keeps cancelled bookings in the list, marked as cancelled', async () => {
    const rock = await createEvent('Rock Night');
    await book(rock, 0, 2, asha);
    const second = await book(rock, 1, 4, ben);
    await request(t.app).post(`/api/bookings/${second.body.booking.id}/cancel`).set(bearer(ben));
    const res = await list();
    expect(res.body.bookings.map((b: { status: string }) => b.status)).toEqual(['cancelled', 'confirmed']);
  });

  it('is an empty list when nobody has booked', async () => {
    await createEvent('Rock Night');
    const res = await list();
    expect(res.body).toEqual({ bookings: [] });
  });

  it('does not change what a customer sees in their own bookings', async () => {
    const rock = await createEvent('Rock Night');
    await book(rock, 0, 1, asha);
    await book(rock, 0, 1, ben);
    const mine = await request(t.app).get('/api/bookings/me').set(bearer(asha));
    expect(mine.body.bookings).toHaveLength(1);
  });
});
