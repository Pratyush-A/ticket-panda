import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { adminToken, buildTestApp, eventBody, sectionBody, userToken, type TestApp } from './helpers/test-app.js';
import { youtubeId } from '../src/youtube.js';

describe('youtubeId', () => {
  it.each([
    ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['https://youtube.com/watch?v=dQw4w9WgXcQ&t=10s', 'dQw4w9WgXcQ'],
    ['https://youtu.be/dQw4w9WgXcQ?si=abc', 'dQw4w9WgXcQ'],
    ['https://www.youtube.com/embed/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['https://www.youtube.com/shorts/dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
    ['https://m.youtube.com/watch?v=dQw4w9WgXcQ', 'dQw4w9WgXcQ'],
  ])('finds the video in %s', (url, id) => expect(youtubeId(url)).toBe(id));

  it.each([['https://vimeo.com/123'], ['https://evil.com/watch?v=dQw4w9WgXcQ'], ['https://www.youtube.com/watch?v=short'], ['javascript:alert(1)'], ['not a url'], ['']])(
    'rejects %s',
    (url) => expect(youtubeId(url)).toBeNull(),
  );
});

describe('a movie trailer', () => {
  let t: TestApp;
  let admin: string;
  let asha: string;
  const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
  beforeEach(async () => {
    if (t) await t.close();
    t = await buildTestApp();
    admin = await adminToken(t);
    asha = await userToken(t, '919876500001');
  });
  afterAll(() => t.close());
  const sections = ['Standard', 'Prime', 'Recliner'].map((name) => sectionBody({ name, seats: 50 }));
  const movie = (extra: Record<string, unknown> = {}) => eventBody({ category: 'movie', screen: 1, sections, ...extra });
  const create = (body: object) => request(t.app).post('/api/events').set(bearer(admin)).send(body);

  it('is stored as a clean watch address and shown to customers', async () => {
    const res = await create(movie({ trailerUrl: 'https://youtu.be/dQw4w9WgXcQ?si=x' }));
    expect(res.status).toBe(201);
    expect(res.body.event.trailerUrl).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    const list = await request(t.app).get('/api/events/search').set(bearer(asha));
    expect(list.body.events[0].trailerUrl).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  });

  it('is optional, and null when missing', async () => {
    const res = await create(movie());
    expect(res.status).toBe(201);
    expect(res.body.event.trailerUrl).toBeNull();
  });

  it('must be a YouTube address', async () => {
    const res = await create(movie({ trailerUrl: 'https://vimeo.com/123' }));
    expect(res.status).toBe(400);
    expect(res.body.fields).toHaveProperty('trailerUrl');
  });

  it('is only for movies', async () => {
    const res = await create(eventBody({ trailerUrl: 'https://youtu.be/dQw4w9WgXcQ' }));
    expect(res.status).toBe(400);
    expect(res.body.fields).toHaveProperty('trailerUrl');
  });

  it('can be changed and removed by the admin', async () => {
    const id = (await create(movie())).body.event.id;
    const put = (body: object) => request(t.app).put(`/api/events/${id}`).set(bearer(admin)).send(body);
    expect((await put({ trailerUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' })).body.event.trailerUrl).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    expect((await put({ trailerUrl: null })).body.event.trailerUrl).toBeNull();
    expect((await put({ trailerUrl: 'https://example.com/x' })).status).toBe(400);
  });
});
