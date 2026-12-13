import { describe, expect, it, vi } from 'vitest';
import { TableFoundrySender } from '../../src/otp/sender.js';

const URL = 'https://connect.example.com/api/otp/v1/abc123/send';
const KEY = 'tfotp_live_testtesttest';

function reply(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}
const providerError = (code: string, message = 'x') => ({ detail: { error: { code, message } } });
const accepted = reply(202, { id: 'r1', status: 'sent', duplicate: false });

describe('TableFoundrySender', () => {
  it('posts the number and code with the bearer key and an idempotency key', async () => {
    const fetchMock = vi.fn().mockResolvedValue(accepted);
    await new TableFoundrySender(URL, KEY, fetchMock).send('919876543210', '482913', 'otp-7');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(URL);
    expect(init.method).toBe('POST');
    expect(init.headers).toMatchObject({ Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': 'otp-7' });
    expect(JSON.parse(init.body)).toEqual({ to: '+919876543210', code: '482913', reference: 'otp-7' });
  });

  it('turns a rate limit from the service into a 429 the person can understand', async () => {
    const fetchMock = vi.fn().mockResolvedValue(reply(429, { detail: { error: { code: 'rate_limited', message: 'x', retry_after_seconds: 600 } } }));
    await expect(new TableFoundrySender(URL, KEY, fetchMock).send('919876543210', '482913', 'r')).rejects.toMatchObject({
      status: 429,
      retryAfterSeconds: 600,
    });
  });

  it('turns an invalid number into a 400 on the phone field', async () => {
    const fetchMock = vi.fn().mockResolvedValue(reply(400, providerError('invalid_number')));
    await expect(new TableFoundrySender(URL, KEY, fetchMock).send('919876543210', '482913', 'r')).rejects.toMatchObject({
      status: 400,
      fields: { phone: expect.any(String) },
    });
  });

  it.each([
    [401, 'invalid_key'],
    [403, 'client_suspended'],
    [503, 'sender_unavailable'],
    [429, 'daily_limit'],
  ])('hides a %i %s from the person as a plain 502', async (status, code) => {
    const fetchMock = vi.fn().mockResolvedValue(reply(status, providerError(code, 'secret internal detail')));
    const error = await new TableFoundrySender(URL, KEY, fetchMock).send('919876543210', '482913', 'r').catch((e) => e);
    expect(error).toMatchObject({ status: 502 });
    expect(String(error.message)).not.toMatch(/secret internal detail|invalid_key|tfotp/i);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('retries once with the same idempotency key after a delivery failure, then succeeds', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(reply(502, providerError('delivery_failed'))).mockResolvedValueOnce(accepted);
    await new TableFoundrySender(URL, KEY, fetchMock).send('919876543210', '482913', 'otp-9');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1]![1].headers['Idempotency-Key']).toBe('otp-9');
  });

  it('retries once after a network error and gives up with a 502 if it fails again', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error('socket hang up'));
    await expect(new TableFoundrySender(URL, KEY, fetchMock).send('919876543210', '482913', 'r')).rejects.toMatchObject({ status: 502 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
