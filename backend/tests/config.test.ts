import { describe, expect, it } from 'vitest';
import { loadConfig } from '../src/config/env.js';

const goodProduction = {
  NODE_ENV: 'production',
  DATABASE_URL: 'postgresql://user:pw@db.example.com:5432/postgres',
  JWT_SECRET: 'f3a9c1d7b2e44a6f8c0d5e1b7a93c2d4e6f80b1a',
  CORS_ORIGINS: 'https://ticketpanda.vercel.app',
} satisfies NodeJS.ProcessEnv;

describe('loadConfig in production', () => {
  it('accepts a proper configuration and splits the allowed origins', () => {
    const config = loadConfig({ ...goodProduction, CORS_ORIGINS: 'https://a.example.com, https://b.example.com' });
    expect(config.corsOrigins).toEqual(['https://a.example.com', 'https://b.example.com']);
  });

  it.each([
    ['a short secret', { JWT_SECRET: 'short-secret' }],
    ['a placeholder secret', { JWT_SECRET: 'change-me-change-me-change-me-change-me-please' }],
    ['a secret that says "your-secret"', { JWT_SECRET: 'your-secret-your-secret-your-secret-your-secret' }],
  ])('refuses %s', (_label, override) => {
    expect(() => loadConfig({ ...goodProduction, ...override })).toThrow(/JWT_SECRET/);
  });

  it('refuses to start without allowed origins, or with a wildcard', () => {
    expect(() => loadConfig({ ...goodProduction, CORS_ORIGINS: '' })).toThrow(/CORS_ORIGINS/);
    expect(() => loadConfig({ ...goodProduction, CORS_ORIGINS: '*' })).toThrow(/CORS_ORIGINS/);
  });

  it.each(['1', 'true', 'yes', 'on'])('refuses any demo switch turned on (%s)', (value) => {
    expect(() => loadConfig({ ...goodProduction, DEMO_MODE: value })).toThrow(/DEMO_MODE/);
  });

  it('lets a demo switch that is off through', () => {
    expect(() => loadConfig({ ...goodProduction, DEMO_MODE: 'false' })).not.toThrow();
  });
});

describe('loadConfig outside production', () => {
  it('allows a short secret and no origins, so local work stays easy', () => {
    const config = loadConfig({ NODE_ENV: 'development', DATABASE_URL: 'postgresql://x', JWT_SECRET: 'dev' });
    expect(config.corsOrigins).toEqual([]);
  });

  it('still requires a database url and a secret', () => {
    expect(() => loadConfig({ JWT_SECRET: 'dev' })).toThrow(/DATABASE_URL/);
    expect(() => loadConfig({ DATABASE_URL: 'postgresql://x' })).toThrow(/JWT_SECRET/);
  });
});
