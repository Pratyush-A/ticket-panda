import { HttpError } from '../common/errors.js';

/** Anything that can deliver a code to a phone. The real one is TableFoundry; tests use a fake. */
export interface OtpSender {
  send(phone: string, code: string, reference: string): Promise<void>;
}

type Fetch = typeof fetch;

const SEND_FAILED = 'We could not send the code just now. Please try again in a minute.';
const TIMEOUT_MS = 10_000;

interface ProviderError {
  detail?: { error?: { code?: string; retry_after_seconds?: number } };
}

/**
 * Delivers codes with the TableFoundry OTP service over WhatsApp. That service only delivers:
 * TicketPanda makes, stores and checks the codes itself. The key stays on the server.
 */
export class TableFoundrySender implements OtpSender {
  constructor(
    private readonly url: string,
    private readonly key: string,
    private readonly fetchImpl: Fetch = fetch,
  ) {}

  async send(phone: string, code: string, reference: string): Promise<void> {
    // The reference doubles as the idempotency key, so a retry after a timeout cannot send two messages.
    for (let attempt = 1; ; attempt++) {
      let retryable: boolean;
      try {
        const res = await this.fetchImpl(this.url, {
          method: 'POST',
          headers: { Authorization: `Bearer ${this.key}`, 'Content-Type': 'application/json', 'Idempotency-Key': reference },
          body: JSON.stringify({ to: `+${phone}`, code, reference }),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (res.status === 202) return;
        const error = ((await res.json().catch(() => ({}))) as ProviderError).detail?.error;
        if (res.status === 429 && error?.code === 'rate_limited') {
          throw new HttpError(429, 'Too many codes were sent to this number. Please wait a little before trying again.', undefined, error.retry_after_seconds);
        }
        if (res.status === 400 && error?.code === 'invalid_number') {
          throw new HttpError(400, 'Please fix the highlighted fields', { phone: 'This does not look like a valid mobile number' });
        }
        retryable = res.status === 502;
        if (!retryable) console.error(`OTP service refused the request: ${res.status} ${error?.code ?? 'unknown'}`);
      } catch (e) {
        if (e instanceof HttpError) throw e;
        retryable = true;
      }
      if (!retryable || attempt >= 2) throw new HttpError(502, SEND_FAILED);
    }
  }
}

/** For local work without credentials: prints the code instead of sending it. Never used in production. */
export class ConsoleSender implements OtpSender {
  async send(phone: string, code: string): Promise<void> {
    console.log(`[dev] one-time code for ${phone}: ${code}`);
  }
}
