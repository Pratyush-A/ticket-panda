import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { adminToken, buildTestApp, daysFromNow, eventBody, userToken, type TestApp } from './helpers/test-app.js';

describe('events', () => {
  let t: TestApp;
  let admin: string;
  let user: string;
  const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

  beforeEach(async () => {
    if (t) await t.close();
    t = await buildTestApp();
    admin = await adminToken(t);
    user = await userToken(t);
  });
  afterAll(() => t.close());

  const create = (body: object, token = admin) => request(t.app).post('/api/events').set(bearer(token)).send(body);

  describe('access', () => {
    it('answers 401 for every events route without a token', async () => {
      expect((await request(t.app).get('/api/events')).status).toBe(401);
      expect((await request(t.app).get('/api/events/search')).status).toBe(401);
      expect((await request(t.app).post('/api/events').send(eventBody())).status).toBe(401);
      expect((await request(t.app).put('/api/events/1').send({})).status).toBe(401);
      expect((await request(t.app).delete('/api/events/1')).status).toBe(401);
      expect((await request(t.app).post('/api/events/1/add-seats').send({ seats: 5 })).status).toBe(401);
    });

    it('answers 403 when a normal user tries an admin action', async () => {
      const { body } = await create(eventBody());
      expect((await create(eventBody({ code: 'X' }), user)).status).toBe(403);
      expect((await request(t.app).put(`/api/events/${body.event.id}`).set(bearer(user)).send({ name: 'Hacked' })).status).toBe(403);
      expect((await request(t.app).delete(`/api/events/${body.event.id}`).set(bearer(user))).status).toBe(403);
      expect((await request(t.app).post(`/api/events/${body.event.id}/add-seats`).set(bearer(user)).send({ seats: 5 })).status).toBe(403);
    });
  });

  describe('POST /api/events', () => {
    it('creates an event for an admin', async () => {
      const res = await create(eventBody());
      expect(res.status).toBe(201);
      expect(res.body.event).toMatchObject({ code: 'ROCK-001', name: 'Rock Night', venue: 'City Arena', category: 'concert', pricePaise: 50_000, seatsAvailable: 100 });
      expect(res.body.event.id).toEqual(expect.any(Number));
    });

    it('rejects a duplicate event code whatever its letter case', async () => {
      await create(eventBody({ code: 'Rock-001' }));
      const res = await create(eventBody({ code: 'ROCK-001', name: 'Other' }));
      expect(res.status).toBe(409);
      expect(res.body.error).toMatch(/code/i);
    });

    it.each([
      ['an unknown category', { category: 'circus' }, 'category'],
      ['a negative price', { pricePaise: -1 }, 'pricePaise'],
      ['a fractional price', { pricePaise: 10.5 }, 'pricePaise'],
      ['negative seats', { seatsAvailable: -5 }, 'seatsAvailable'],
      ['fractional seats', { seatsAvailable: 2.5 }, 'seatsAvailable'],
      ['a bad date', { startsAt: 'next friday' }, 'startsAt'],
      ['an empty name', { name: '  ' }, 'name'],
      ['a missing venue', { venue: undefined }, 'venue'],
    ])('rejects %s with a message about the field', async (_label, override, field) => {
      const res = await create(eventBody(override));
      expect(res.status).toBe(400);
      expect(res.body.fields).toHaveProperty(field);
    });
  });

  describe('GET /api/events', () => {
    it('lists only upcoming events, soonest first', async () => {
      await create(eventBody({ code: 'LATE', name: 'Later', startsAt: daysFromNow(20) }));
      await create(eventBody({ code: 'SOON', name: 'Sooner', startsAt: daysFromNow(2) }));
      await create(eventBody({ code: 'PAST', name: 'Gone', startsAt: daysFromNow(-3) }));
      const res = await request(t.app).get('/api/events').set(bearer(user));
      expect(res.status).toBe(200);
      expect(res.body.events.map((e: { code: string }) => e.code)).toEqual(['SOON', 'LATE']);
    });
  });

  describe('GET /api/events/search', () => {
    beforeEach(async () => {
      await create(eventBody({ code: 'A', name: 'Rock Night', venue: 'City Arena', category: 'concert', pricePaise: 50_000, startsAt: daysFromNow(5) }));
      await create(eventBody({ code: 'B', name: 'Tech Summit', venue: 'Expo Hall', category: 'conference', pricePaise: 200_000, startsAt: daysFromNow(15) }));
      await create(eventBody({ code: 'C', name: 'Cup Final', venue: 'City Stadium', category: 'sports', pricePaise: 100_000, startsAt: daysFromNow(25) }));
    });
    const codes = async (query: string) => {
      const res = await request(t.app).get(`/api/events/search?${query}`).set(bearer(user));
      expect(res.status).toBe(200);
      return res.body.events.map((e: { code: string }) => e.code);
    };

    it('finds by part of the name, ignoring case', async () => expect(await codes('name=night')).toEqual(['A']));
    it('finds by part of the venue', async () => expect(await codes('venue=city')).toEqual(['A', 'C']));
    it('finds by category', async () => expect(await codes('category=conference')).toEqual(['B']));
    it('finds by price range in paise', async () => expect(await codes('minPrice=60000&maxPrice=150000')).toEqual(['C']));
    it('finds by date range', async () => {
      const from = encodeURIComponent(daysFromNow(10));
      const to = encodeURIComponent(daysFromNow(20));
      expect(await codes(`from=${from}&to=${to}`)).toEqual(['B']);
    });
    it('combines filters', async () => expect(await codes('venue=city&maxPrice=60000')).toEqual(['A']));
    it('returns everything upcoming when no filter is given', async () => expect(await codes('')).toEqual(['A', 'B', 'C']));
    it('rejects a filter that is not valid with 400', async () => {
      const res = await request(t.app).get('/api/events/search?minPrice=abc').set(bearer(user));
      expect(res.status).toBe(400);
    });
  });

  describe('PUT /api/events/:id', () => {
    it('updates the details of an event', async () => {
      const { body } = await create(eventBody());
      const res = await request(t.app).put(`/api/events/${body.event.id}`).set(bearer(admin)).send({ name: 'Rock Night II', pricePaise: 60_000 });
      expect(res.status).toBe(200);
      expect(res.body.event).toMatchObject({ name: 'Rock Night II', pricePaise: 60_000, venue: 'City Arena' });
    });

    it('lets an event keep its own code, even with a different letter case', async () => {
      const { body } = await create(eventBody({ code: 'ROCK-001' }));
      const res = await request(t.app).put(`/api/events/${body.event.id}`).set(bearer(admin)).send({ code: 'rock-001' });
      expect(res.status).toBe(200);
    });

    it('rejects a code that another event already uses', async () => {
      await create(eventBody({ code: 'TAKEN' }));
      const { body } = await create(eventBody({ code: 'MINE' }));
      const res = await request(t.app).put(`/api/events/${body.event.id}`).set(bearer(admin)).send({ code: 'taken' });
      expect(res.status).toBe(409);
    });

    it('does not change seats, which only add-seats and bookings may do', async () => {
      const { body } = await create(eventBody());
      const res = await request(t.app).put(`/api/events/${body.event.id}`).set(bearer(admin)).send({ seatsAvailable: 5 });
      expect(res.body.event.seatsAvailable).toBe(100);
    });

    it('answers 404 for an unknown event and 400 for a bad field', async () => {
      expect((await request(t.app).put('/api/events/999').set(bearer(admin)).send({ name: 'x' })).status).toBe(404);
      const { body } = await create(eventBody());
      expect((await request(t.app).put(`/api/events/${body.event.id}`).set(bearer(admin)).send({ pricePaise: -5 })).status).toBe(400);
    });
  });

  describe('DELETE /api/events/:id', () => {
    it('deletes an event', async () => {
      const { body } = await create(eventBody());
      expect((await request(t.app).delete(`/api/events/${body.event.id}`).set(bearer(admin))).status).toBe(204);
      expect((await request(t.app).get('/api/events').set(bearer(user))).body.events).toHaveLength(0);
    });

    it('answers 404 for an unknown event, including a non-numeric id', async () => {
      expect((await request(t.app).delete('/api/events/999').set(bearer(admin))).status).toBe(404);
      expect((await request(t.app).delete('/api/events/abc').set(bearer(admin))).status).toBe(404);
    });
  });

  describe('POST /api/events/:id/add-seats', () => {
    it('adds seats to the event', async () => {
      const { body } = await create(eventBody({ seatsAvailable: 10 }));
      const res = await request(t.app).post(`/api/events/${body.event.id}/add-seats`).set(bearer(admin)).send({ seats: 50 });
      expect(res.status).toBe(200);
      expect(res.body.event.seatsAvailable).toBe(60);
    });

    it.each([[0], [-3], [2.5], ['ten']])('rejects %s seats and leaves the count alone', async (seats) => {
      const { body } = await create(eventBody({ seatsAvailable: 10 }));
      const res = await request(t.app).post(`/api/events/${body.event.id}/add-seats`).set(bearer(admin)).send({ seats });
      expect(res.status).toBe(400);
      const list = await request(t.app).get('/api/events').set(bearer(user));
      expect(list.body.events[0].seatsAvailable).toBe(10);
    });

    it('answers 404 for an unknown event', async () => {
      expect((await request(t.app).post('/api/events/999/add-seats').set(bearer(admin)).send({ seats: 5 })).status).toBe(404);
    });
  });
});
