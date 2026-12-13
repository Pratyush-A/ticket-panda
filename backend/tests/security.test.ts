import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config/env.js';
import { buildTestApp, type TestApp } from './helpers/test-app.js';

describe('web security', () => {
  let t: TestApp;
  let app: ReturnType<typeof createApp>;

  beforeAll(async () => {
    t = await buildTestApp();
    app = createApp({ db: t.db, config: { ...loadConfig(), corsOrigins: ['https://ticketpanda.vercel.app'] } });
  });
  afterAll(() => t.close());

  it('lets the listed frontend call the API', async () => {
    const res = await request(app).get('/api/health').set('Origin', 'https://ticketpanda.vercel.app');
    expect(res.headers['access-control-allow-origin']).toBe('https://ticketpanda.vercel.app');
  });

  it('does not allow other websites to call the API from a browser', async () => {
    const res = await request(app).get('/api/health').set('Origin', 'https://evil.example.com');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('answers the browser preflight for the Authorization header', async () => {
    const res = await request(app)
      .options('/api/events')
      .set('Origin', 'https://ticketpanda.vercel.app')
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'authorization,content-type');
    expect(res.status).toBeLessThan(300);
    expect(res.headers['access-control-allow-headers']).toMatch(/authorization/i);
  });

  it('sends basic security headers and hides the framework name', async () => {
    const res = await request(app).get('/api/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('answers unknown API paths with JSON 404, not an HTML page', async () => {
    const res = await request(app).get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.body.error).toMatch(/not found/i);
  });
});
