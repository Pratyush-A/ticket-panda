import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, createApiClient } from './client';

const reply = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));

describe('api client', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('sends JSON to the configured address and returns the parsed answer', async () => {
    const fetchMock = vi.fn().mockReturnValue(reply(200, { events: [] }));
    vi.stubGlobal('fetch', fetchMock);
    const api = createApiClient({ baseUrl: 'https://api.test', getToken: () => null });
    const result = await api.request('POST', '/api/events', { name: 'x' });
    expect(result).toEqual({ events: [] });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://api.test/api/events');
    expect(init.method).toBe('POST');
    expect(init.headers['Content-Type']).toBe('application/json');
    expect(JSON.parse(init.body)).toEqual({ name: 'x' });
  });

  it('adds the token when there is one, and leaves the header off when there is not', async () => {
    const fetchMock = vi.fn().mockImplementation(() => reply(200, {}));
    vi.stubGlobal('fetch', fetchMock);
    await createApiClient({ baseUrl: '', getToken: () => 'abc' }).request('GET', '/api/events');
    await createApiClient({ baseUrl: '', getToken: () => null }).request('GET', '/api/events');
    expect(fetchMock.mock.calls[0]![1].headers.Authorization).toBe('Bearer abc');
    expect(fetchMock.mock.calls[1]![1].headers.Authorization).toBeUndefined();
  });

  it('throws an ApiError carrying the status, message and field errors', async () => {
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(reply(400, { error: 'Please fix the highlighted fields', fields: { email: 'Enter a valid email' } })));
    const api = createApiClient({ baseUrl: '', getToken: () => null });
    const error = await api.request('POST', '/api/auth/register', {}).catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 400, message: 'Please fix the highlighted fields', fields: { email: 'Enter a valid email' } });
  });

  it('turns a network failure into a plain message, not a raw browser error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    const error = (await createApiClient({ baseUrl: '', getToken: () => null }).request('GET', '/api/events').catch((e) => e)) as ApiError;
    expect(error).toMatchObject({ status: 0 });
    expect(error.message).toMatch(/reach the server/i);
  });

  it('tells the app to log out when a logged-in request is refused with 401', async () => {
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(reply(401, { error: 'Please log in' })));
    const onUnauthorized = vi.fn();
    const api = createApiClient({ baseUrl: '', getToken: () => 'old-token', onUnauthorized });
    await api.request('GET', '/api/bookings/me').catch(() => undefined);
    expect(onUnauthorized).toHaveBeenCalledOnce();
  });

  it('does not log out when a login attempt itself gets 401', async () => {
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(reply(401, { error: 'Email or password is incorrect' })));
    const onUnauthorized = vi.fn();
    const api = createApiClient({ baseUrl: '', getToken: () => null, onUnauthorized });
    await api.request('POST', '/api/auth/login', {}).catch(() => undefined);
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('handles an empty 204 answer', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 204 })));
    expect(await createApiClient({ baseUrl: '', getToken: () => 't' }).request('DELETE', '/api/events/1')).toBeUndefined();
  });
});
