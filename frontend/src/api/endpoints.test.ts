import { afterEach, describe, expect, it, vi } from 'vitest';
import { searchEvents } from './endpoints';

describe('searchEvents', () => {
  afterEach(() => vi.unstubAllGlobals());
  const lastUrl = (fn: ReturnType<typeof vi.fn>) => String(fn.mock.calls.at(-1)![0]);
  const stub = () => {
    const fn = vi.fn().mockResolvedValue(new Response(JSON.stringify({ events: [] }), { status: 200 }));
    vi.stubGlobal('fetch', fn);
    return fn;
  };

  it('sends every filled filter and leaves empty ones out', async () => {
    const fn = stub();
    await searchEvents({ name: 'rock', venue: '', category: 'concert', minPrice: 10_000, maxPrice: '', from: '2026-12-20T00:00:00.000Z' });
    const url = new URL(lastUrl(fn), 'http://x');
    expect(url.pathname).toBe('/api/events/search');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      name: 'rock', category: 'concert', minPrice: '10000', from: '2026-12-20T00:00:00.000Z',
    });
  });

  it('asks for the plain list address when there are no filters', async () => {
    const fn = stub();
    await searchEvents({});
    expect(lastUrl(fn)).not.toContain('?');
  });
});
