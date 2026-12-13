import type { OtpSender } from '../../src/otp/sender.js';

export interface SentCode {
  phone: string;
  code: string;
  reference: string;
}

/** Stands in for the WhatsApp service in tests: remembers what would have been sent. */
export class FakeOtpSender implements OtpSender {
  sent: SentCode[] = [];
  failWith?: Error;

  async send(phone: string, code: string, reference: string): Promise<void> {
    if (this.failWith) throw this.failWith;
    this.sent.push({ phone, code, reference });
  }

  get last(): SentCode {
    const last = this.sent.at(-1);
    if (!last) throw new Error('No code was sent');
    return last;
  }
}
