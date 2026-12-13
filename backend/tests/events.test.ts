import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { adminToken, buildTestApp, daysFromNow, eventBody, PNG_DATA_URL, sectionBody, userToken, venueBody, type TestApp } from './helpers/test-app.js';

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
  const search = async (query: string) => {
    const res = await request(t.app).get(`/api/events/search?${query}`).set(bearer(user));
    expect(res.status).toBe(200);
    return res.body.events.map((e: { name: string }) => e.name);
  };

  describe('access', () => {
    it('answers 401 for every events route without a token, except thumbnails', async () => {
      expect((await request(t.app).get('/api/events')).status).toBe(401);
      expect((await request(t.app).get('/api/events/search')).status).toBe(401);
      expect((await request(t.app).get('/api/events/filters')).status).toBe(401);
      expect((await request(t.app).post('/api/events').send(eventBody())).status).toBe(401);
      expect((await request(t.app).put('/api/events/1').send({})).status).toBe(401);
      expect((await request(t.app).delete('/api/events/1')).status).toBe(401);
      expect((await request(t.app).post('/api/events/1/add-seats').send({ sectionId: 1, seats: 5 })).status).toBe(401);
    });

    it('answers 403 when a normal user tries an admin action', async () => {
      const { body } = await create(eventBody());
      expect((await create(eventBody(), user)).status).toBe(403);
      expect((await request(t.app).put(`/api/events/${body.event.id}`).set(bearer(user)).send({ name: 'Hacked' })).status).toBe(403);
      expect((await request(t.app).delete(`/api/events/${body.event.id}`).set(bearer(user))).status).toBe(403);
      expect((await request(t.app).post(`/api/events/${body.event.id}/add-seats`).set(bearer(user)).send({ sectionId: 1, seats: 5 })).status).toBe(403);
    });
  });

  describe('the event code', () => {
    it('is made by the server in a fixed shape', async () => {
      const res = await create(eventBody());
      expect(res.status).toBe(201);
      expect(res.body.event.code).toMatch(/^TP-\d{5}-[A-Z0-9]{3}$/);
    });

    it('ignores a code sent by the caller', async () => {
      const res = await create({ ...eventBody(), code: 'MINE-1' });
      expect(res.body.event.code).not.toBe('MINE-1');
    });

    it('is different for every event, even when many are created at the same moment', async () => {
      const results = await Promise.all(Array.from({ length: 15 }, () => create(eventBody())));
      expect(results.every((r) => r.status === 201)).toBe(true);
      const codes = results.map((r) => r.body.event.code);
      expect(new Set(codes.map((c: string) => c.toLowerCase())).size).toBe(15);
    });

    it('is never handed out again after the event is deleted', async () => {
      const first = (await create(eventBody())).body.event;
      await request(t.app).delete(`/api/events/${first.id}`).set(bearer(admin));
      const second = (await create(eventBody())).body.event;
      expect(second.code).not.toBe(first.code);
      expect(Number(second.code.slice(3, 8))).toBeGreaterThan(Number(first.code.slice(3, 8)));
    });

    it('cannot be changed by an edit', async () => {
      const { event } = (await create(eventBody())).body;
      const res = await request(t.app).put(`/api/events/${event.id}`).set(bearer(admin)).send({ code: 'HACKED-1', name: 'Renamed' });
      expect(res.status).toBe(200);
      expect(res.body.event.code).toBe(event.code);
    });
  });

  describe('POST /api/events', () => {
    it('creates an event with a structured venue and ticket sections, for an admin', async () => {
      const res = await create(
        eventBody({
          sections: [
            sectionBody({ name: 'Corner A', seats: 40, pricePaise: 150_000, groupPrices: [{ tickets: 3, totalPaise: 330_000 }] }),
            sectionBody({ name: 'Corner B', seats: 60, pricePaise: 100_000, groupPrices: [{ tickets: 3, totalPaise: 240_000 }, { tickets: 6, totalPaise: 420_000 }] }),
          ],
        }),
      );
      expect(res.status).toBe(201);
      const e = res.body.event;
      expect(e).toMatchObject({
        name: 'Rock Night',
        category: 'concert',
        venue: { name: 'City Arena', addressLine1: '12 MG Road', addressLine2: 'Near Trinity Circle', addressLine3: '', city: 'Bengaluru', state: 'Karnataka', pincode: '560001' },
        seatsAvailable: 100,
        fromPaise: 70_000,
        thumbnailUrl: null,
      });
      expect(e.sections).toHaveLength(2);
      expect(e.sections[0]).toMatchObject({ name: 'Corner A', seatsAvailable: 40, pricePaise: 150_000, groupPrices: [{ tickets: 3, totalPaise: 330_000 }] });
      expect(e.sections[1].groupPrices).toEqual([{ tickets: 3, totalPaise: 240_000 }, { tickets: 6, totalPaise: 420_000 }]);
      expect(e.sections[0].id).toEqual(expect.any(Number));
    });

    it('treats address lines 2 and 3 as optional', async () => {
      const res = await create(eventBody({ venue: { name: 'Hall', addressLine1: '1 Main St', city: 'Pune', state: 'Maharashtra', pincode: '411001' } }));
      expect(res.status).toBe(201);
      expect(res.body.event.venue).toMatchObject({ addressLine2: '', addressLine3: '' });
    });

    it.each([
      ['an unknown category', { category: 'circus' }, 'category'],
      ['a bad date', { startsAt: 'next friday' }, 'startsAt'],
      ['an empty name', { name: '  ' }, 'name'],
      ['a missing venue', { venue: undefined }, 'venue'],
      ['no venue name', { venue: venueBody({ name: ' ' }) }, 'venue.name'],
      ['no address line 1', { venue: venueBody({ addressLine1: '' }) }, 'venue.addressLine1'],
      ['no city', { venue: venueBody({ city: '' }) }, 'venue.city'],
      ['a state that does not exist', { venue: venueBody({ state: 'Atlantis' }) }, 'venue.state'],
      ['a pincode with five digits', { venue: venueBody({ pincode: '56001' }) }, 'venue.pincode'],
      ['a pincode with letters', { venue: venueBody({ pincode: '56O001' }) }, 'venue.pincode'],
      ['no sections', { sections: [] }, 'sections'],
      ['more than ten sections', { sections: Array.from({ length: 11 }, (_, i) => sectionBody({ name: `S${i}` })) }, 'sections'],
      ['two sections with the same name in different letter case', { sections: [sectionBody({ name: 'Corner A' }), sectionBody({ name: 'corner a' })] }, 'sections'],
      ['a blank section name', { sections: [sectionBody({ name: ' ' })] }, 'sections.0.name'],
      ['a negative price', { sections: [sectionBody({ pricePaise: -1 })] }, 'sections.0.pricePaise'],
      ['a fractional price', { sections: [sectionBody({ pricePaise: 10.5 })] }, 'sections.0.pricePaise'],
      ['negative seats', { sections: [sectionBody({ seats: -5 })] }, 'sections.0.seats'],
      ['fractional seats', { sections: [sectionBody({ seats: 2.5 })] }, 'sections.0.seats'],
      ['a group price for a group of one', { sections: [sectionBody({ groupPrices: [{ tickets: 1, totalPaise: 100 }] })] }, 'sections.0.groupPrices.0.tickets'],
      ['a group price dearer than buying the tickets one by one', { sections: [sectionBody({ groupPrices: [{ tickets: 3, totalPaise: 160_000 }] })] }, 'sections.0.groupPrices.0.totalPaise'],
      ['the same group size listed twice', { sections: [sectionBody({ groupPrices: [{ tickets: 3, totalPaise: 120_000 }, { tickets: 3, totalPaise: 100_000 }] })] }, 'sections.0.groupPrices.1.tickets'],
      ['a group dearer than two smaller groups that make up the same tickets', { sections: [sectionBody({ pricePaise: 30_000, groupPrices: [{ tickets: 2, totalPaise: 57_000 }, { tickets: 4, totalPaise: 115_000 }] })] }, 'sections.0.groupPrices.1.totalPaise'],
      ['more than five group prices in one section', { sections: [sectionBody({ groupPrices: [2, 3, 4, 5, 6, 7].map((n) => ({ tickets: n, totalPaise: n * 40_000 })) })] }, 'sections.0.groupPrices'],
    ])('rejects %s, naming the field', async (_label, override, field) => {
      const res = await create(eventBody(override));
      expect(res.status).toBe(400);
      expect(res.body.fields).toHaveProperty([field]);
    });

    it('stores a thumbnail and serves it publicly, with headers that let the website show it', async () => {
      const res = await create(eventBody({ thumbnail: PNG_DATA_URL }));
      expect(res.status).toBe(201);
      expect(res.body.event.thumbnailUrl).toMatch(new RegExp(`^/api/events/${res.body.event.id}/thumbnail\\?v=\\d+$`));
      const image = await request(t.app).get(res.body.event.thumbnailUrl.split('?')[0]);
      expect(image.status).toBe(200);
      expect(image.headers['content-type']).toBe('image/png');
      expect(image.headers['cross-origin-resource-policy']).toBe('cross-origin');
      expect(Buffer.from(image.body).subarray(1, 4).toString()).toBe('PNG');
    });

    it.each([
      ['a file that is not an image type we accept', 'data:text/html;base64,PGgxPmhpPC9oMT4='],
      ['text that is not a data address', 'https://example.com/a.png'],
      ['an image whose bytes are not what its type says', 'data:image/png;base64,' + Buffer.from('<script>alert(1)</script>').toString('base64')],
    ])('rejects %s as a thumbnail', async (_label, thumbnail) => {
      const res = await create(eventBody({ thumbnail }));
      expect(res.status).toBe(400);
      expect(res.body.fields).toHaveProperty('thumbnail');
    });

    it('rejects a thumbnail larger than 300 KB', async () => {
      const big = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(310_000)]);
      const res = await create(eventBody({ thumbnail: `data:image/png;base64,${big.toString('base64')}` }));
      expect(res.status).toBe(400);
      expect(res.body.fields.thumbnail).toMatch(/300/);
    });

    it('answers 404 for the thumbnail of an event that has none', async () => {
      const { event } = (await create(eventBody())).body;
      expect((await request(t.app).get(`/api/events/${event.id}/thumbnail`)).status).toBe(404);
    });
  });

  describe('GET /api/events', () => {
    it('lists only upcoming events, soonest first', async () => {
      await create(eventBody({ name: 'Later', startsAt: daysFromNow(20) }));
      await create(eventBody({ name: 'Sooner', startsAt: daysFromNow(2) }));
      await create(eventBody({ name: 'Gone', startsAt: daysFromNow(-3) }));
      const res = await request(t.app).get('/api/events').set(bearer(user));
      expect(res.status).toBe(200);
      expect(res.body.events.map((e: { name: string }) => e.name)).toEqual(['Sooner', 'Later']);
    });
  });

  describe('GET /api/events/search', () => {
    beforeEach(async () => {
      await create(eventBody({ name: 'Rock Night', venue: venueBody({ name: 'City Arena', city: 'Bengaluru', state: 'Karnataka' }), category: 'concert', sections: [sectionBody({ pricePaise: 50_000 })], startsAt: daysFromNow(5) }));
      await create(eventBody({ name: 'Tech Summit', venue: venueBody({ name: 'Expo Hall', city: 'Mumbai', state: 'Maharashtra', pincode: '400001' }), category: 'conference', sections: [sectionBody({ pricePaise: 200_000 })], startsAt: daysFromNow(15) }));
      await create(
        eventBody({
          name: 'Cup Final',
          venue: venueBody({ name: 'City Stadium', city: 'Mumbai', state: 'Maharashtra', pincode: '400002' }),
          category: 'sports',
          sections: [sectionBody({ name: 'East', pricePaise: 100_000 }), sectionBody({ name: 'West', pricePaise: 300_000 })],
          startsAt: daysFromNow(25),
        }),
      );
    });

    it('finds by part of the name, ignoring case', async () => expect(await search('name=night')).toEqual(['Rock Night']));
    it('finds by part of the venue name', async () => expect(await search('venue=city')).toEqual(['Rock Night', 'Cup Final']));
    it('finds by city, ignoring case', async () => expect(await search('city=mumbai')).toEqual(['Tech Summit', 'Cup Final']));
    it('finds by state', async () => expect(await search('state=Karnataka')).toEqual(['Rock Night']));
    it('finds by category', async () => expect(await search('category=conference')).toEqual(['Tech Summit']));
    it('finds by the single-ticket price of any section, in paise', async () => {
      expect(await search('minPrice=60000&maxPrice=150000')).toEqual(['Cup Final']);
      expect(await search('minPrice=250000')).toEqual(['Cup Final']);
      expect(await search('maxPrice=60000')).toEqual(['Rock Night']);
    });
    it('finds by date range', async () => {
      const from = encodeURIComponent(daysFromNow(10));
      const to = encodeURIComponent(daysFromNow(20));
      expect(await search(`from=${from}&to=${to}`)).toEqual(['Tech Summit']);
    });
    it('combines filters', async () => expect(await search('city=mumbai&category=sports')).toEqual(['Cup Final']));
    it('returns everything upcoming when no filter is given', async () => expect(await search('')).toEqual(['Rock Night', 'Tech Summit', 'Cup Final']));
    it('rejects a filter that is not valid with 400', async () => {
      expect((await request(t.app).get('/api/events/search?minPrice=abc').set(bearer(user))).status).toBe(400);
    });
  });

  describe('GET /api/events/filters', () => {
    it('lists the cities and states that have upcoming events, once each and in order', async () => {
      await create(eventBody({ venue: venueBody({ city: 'Mumbai', state: 'Maharashtra', pincode: '400001' }) }));
      await create(eventBody({ venue: venueBody({ city: 'Mumbai', state: 'Maharashtra', pincode: '400002' }) }));
      await create(eventBody({ venue: venueBody({ city: 'Bengaluru', state: 'Karnataka' }) }));
      await create(eventBody({ venue: venueBody({ city: 'Chennai', state: 'Tamil Nadu', pincode: '600001' }), startsAt: daysFromNow(-2) }));
      const res = await request(t.app).get('/api/events/filters').set(bearer(user));
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ cities: ['Bengaluru', 'Mumbai'], states: ['Karnataka', 'Maharashtra'] });
    });
  });

  describe('PUT /api/events/:id', () => {
    it('updates the details and the venue of an event', async () => {
      const { event } = (await create(eventBody())).body;
      const res = await request(t.app)
        .put(`/api/events/${event.id}`)
        .set(bearer(admin))
        .send({ name: 'Rock Night II', venue: venueBody({ city: 'Mysuru', pincode: '570001' }) });
      expect(res.status).toBe(200);
      expect(res.body.event).toMatchObject({ name: 'Rock Night II', venue: { city: 'Mysuru', pincode: '570001', name: 'City Arena' } });
    });

    it('changes the prices of a section and its group prices, leaving seats alone', async () => {
      const { event } = (await create(eventBody({ sections: [sectionBody({ name: 'Corner A', seats: 40 })] }))).body;
      const sectionId = event.sections[0].id;
      const res = await request(t.app)
        .put(`/api/events/${event.id}`)
        .set(bearer(admin))
        .send({ sections: [{ id: sectionId, pricePaise: 60_000, groupPrices: [{ tickets: 4, totalPaise: 180_000 }] }] });
      expect(res.status).toBe(200);
      expect(res.body.event.sections[0]).toMatchObject({ id: sectionId, seatsAvailable: 40, pricePaise: 60_000, groupPrices: [{ tickets: 4, totalPaise: 180_000 }] });
    });

    it('refuses to change a section that belongs to another event', async () => {
      const a = (await create(eventBody())).body.event;
      const b = (await create(eventBody())).body.event;
      const res = await request(t.app).put(`/api/events/${a.id}`).set(bearer(admin)).send({ sections: [{ id: b.sections[0].id, pricePaise: 1, groupPrices: [] }] });
      expect(res.status).toBe(404);
    });

    it('replaces the thumbnail, and removes it when sent as null', async () => {
      const { event } = (await create(eventBody())).body;
      const added = await request(t.app).put(`/api/events/${event.id}`).set(bearer(admin)).send({ thumbnail: PNG_DATA_URL });
      expect(added.body.event.thumbnailUrl).toEqual(expect.any(String));
      const removed = await request(t.app).put(`/api/events/${event.id}`).set(bearer(admin)).send({ thumbnail: null });
      expect(removed.body.event.thumbnailUrl).toBeNull();
      expect((await request(t.app).get(`/api/events/${event.id}/thumbnail`)).status).toBe(404);
    });

    it('answers 404 for an unknown event and 400 for a bad field', async () => {
      expect((await request(t.app).put('/api/events/999').set(bearer(admin)).send({ name: 'x' })).status).toBe(404);
      const { event } = (await create(eventBody())).body;
      expect((await request(t.app).put(`/api/events/${event.id}`).set(bearer(admin)).send({ venue: venueBody({ pincode: '1' }) })).status).toBe(400);
    });
  });

  describe('DELETE /api/events/:id', () => {
    it('deletes an event and its sections', async () => {
      const { event } = (await create(eventBody())).body;
      expect((await request(t.app).delete(`/api/events/${event.id}`).set(bearer(admin))).status).toBe(204);
      expect((await request(t.app).get('/api/events').set(bearer(user))).body.events).toHaveLength(0);
      expect((await t.db.query('SELECT 1 FROM event_sections')).rowCount).toBe(0);
    });

    it('answers 404 for an unknown event, including a non-numeric id', async () => {
      expect((await request(t.app).delete('/api/events/999').set(bearer(admin))).status).toBe(404);
      expect((await request(t.app).delete('/api/events/abc').set(bearer(admin))).status).toBe(404);
    });
  });

  describe('POST /api/events/:id/add-seats', () => {
    it('adds seats to one section only', async () => {
      const { event } = (await create(eventBody({ sections: [sectionBody({ name: 'A', seats: 10 }), sectionBody({ name: 'B', seats: 10 })] }))).body;
      const res = await request(t.app).post(`/api/events/${event.id}/add-seats`).set(bearer(admin)).send({ sectionId: event.sections[1].id, seats: 50 });
      expect(res.status).toBe(200);
      expect(res.body.event.sections.map((s: { seatsAvailable: number }) => s.seatsAvailable)).toEqual([10, 60]);
      expect(res.body.event.seatsAvailable).toBe(70);
    });

    it.each([[0], [-3], [2.5], ['ten']])('rejects %s seats and leaves the count alone', async (seats) => {
      const { event } = (await create(eventBody({ sections: [sectionBody({ seats: 10 })] }))).body;
      const res = await request(t.app).post(`/api/events/${event.id}/add-seats`).set(bearer(admin)).send({ sectionId: event.sections[0].id, seats });
      expect(res.status).toBe(400);
      expect((await request(t.app).get('/api/events').set(bearer(user))).body.events[0].seatsAvailable).toBe(10);
    });

    it('answers 404 for an unknown event, and for a section of another event', async () => {
      expect((await request(t.app).post('/api/events/999/add-seats').set(bearer(admin)).send({ sectionId: 1, seats: 5 })).status).toBe(404);
      const a = (await create(eventBody())).body.event;
      const b = (await create(eventBody())).body.event;
      expect((await request(t.app).post(`/api/events/${a.id}/add-seats`).set(bearer(admin)).send({ sectionId: b.sections[0].id, seats: 5 })).status).toBe(404);
    });
  });
});
