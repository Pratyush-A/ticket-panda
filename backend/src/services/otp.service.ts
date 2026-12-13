import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { HttpError } from '../common/errors.js';
import type { Config } from '../config/env.js';
import { normalizePhone } from '../otp/phone.js';
import type { OtpSender } from '../otp/sender.js';
import { MAX_ATTEMPTS, type OtpRepo } from '../repositories/otp.repo.js';
import type { UsersRepo } from '../repositories/users.repo.js';
import type { AuthResult, AuthService } from './auth.service.js';

export type Purpose = 'signup' | 'login';

export const CODE_TTL_SECONDS = 300;
export const RESEND_AFTER_SECONDS = 30;
export const MAX_CODES_PER_HOUR = 5;

const BAD_CODE = 'That code is not right or has expired';
const HAS_ACCOUNT = 'This number already has an account. Log in instead.';

/**
 * Makes, stores and checks the one-time codes. The TableFoundry service only delivers them.
 * A code is six digits, lasts five minutes, allows five tries and works once.
 */
export class OtpService {
  constructor(
    private readonly otp: OtpRepo,
    private readonly users: UsersRepo,
    private readonly auth: AuthService,
    private readonly sender: OtpSender,
    private readonly config: Config,
  ) {}

  async requestCode(purpose: Purpose, rawPhone: string, rawName?: string): Promise<{ sent: true; expiresInSeconds: number; resendAfterSeconds: number; newAccount: boolean }> {
    const phone = normalizePhone(rawPhone);
    const name = rawName?.trim() ?? '';
    if (purpose === 'signup' && !name) throw new HttpError(400, 'Please fix the highlighted fields', { name: 'Name is required' });
    if (name.length > 100) throw new HttpError(400, 'Please fix the highlighted fields', { name: 'Use 100 characters or fewer' });

    const existing = await this.users.findByPhone(phone);
    if (purpose === 'signup' && existing) throw new HttpError(409, HAS_ACCOUNT);

    // A login with a number that has no account is really a sign-up: the code is sent as usual, and the screen is told
    // so it can ask for a name. (This does reveal whether a number has an account; the person asked for exactly that.)
    const answer = { sent: true as const, expiresInSeconds: CODE_TTL_SECONDS, resendAfterSeconds: RESEND_AFTER_SECONDS, newAccount: purpose === 'login' && !existing };

    const activity = await this.otp.recentActivity(phone, RESEND_AFTER_SECONDS);
    if (activity.waitSeconds > 0) {
      throw new HttpError(429, 'Please wait a moment before asking for another code', undefined, activity.waitSeconds);
    }
    if (activity.lastHour >= MAX_CODES_PER_HOUR) {
      throw new HttpError(429, 'Too many codes were sent to this number. Please try again later.', undefined, activity.hourFreesInSeconds);
    }

    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const id = await this.otp.create(phone, purpose, purpose === 'signup' ? name : null, this.hash(phone, purpose, code), CODE_TTL_SECONDS);
    try {
      await this.sender.send(phone, code, `otp-${id}`);
    } catch (e) {
      await this.otp.remove(id);
      throw e;
    }
    return answer;
  }

  async verifyCode(purpose: Purpose, rawPhone: string, code: string, rawName?: string): Promise<AuthResult & { created: boolean }> {
    const phone = normalizePhone(rawPhone);
    const row = await this.otp.findActive(phone, purpose);
    if (!row) throw new HttpError(400, BAD_CODE);

    if (!this.matches(row.code_hash, this.hash(phone, purpose, code))) {
      // Five wrong tries and this code is dead, so a six-digit code cannot be guessed by brute force.
      if ((await this.otp.addFailedAttempt(row.id)) >= MAX_ATTEMPTS) await this.otp.consume(row.id);
      throw new HttpError(400, BAD_CODE);
    }

    const name = rawName?.trim() ?? '';
    const existing = purpose === 'login' ? await this.users.findByPhone(phone) : undefined;
    // A login for a number with no account becomes a sign-up, which needs a name. Ask before the code is used up.
    if (purpose === 'login' && !existing) {
      if (!name) throw new HttpError(400, 'Please fix the highlighted fields', { name: 'Enter your name to create your account' });
      if (name.length > 100) throw new HttpError(400, 'Please fix the highlighted fields', { name: 'Use 100 characters or fewer' });
    }
    if (!(await this.otp.consume(row.id))) throw new HttpError(400, BAD_CODE);

    if (purpose === 'signup') {
      const user = await this.users.createCustomer(row.name ?? 'Guest', phone);
      if (!user) throw new HttpError(409, HAS_ACCOUNT);
      return { ...this.auth.issueSession(user), created: true };
    }
    if (existing) return { ...this.auth.issueSession(existing), created: false };
    const created = await this.users.createCustomer(name, phone);
    if (created) return { ...this.auth.issueSession(created), created: true };
    // Someone else made the account a moment ago: sign in to it.
    const now = await this.users.findByPhone(phone);
    if (!now) throw new HttpError(400, BAD_CODE);
    return { ...this.auth.issueSession(now), created: false };
  }

  /** A keyed hash: even someone who reads the table cannot turn a hash back into one of a million codes without the key. */
  private hash(phone: string, purpose: Purpose, code: string): string {
    return createHmac('sha256', this.config.jwtSecret).update(`${phone}:${purpose}:${code}`).digest('hex');
  }

  private matches(a: string, b: string): boolean {
    return timingSafeEqual(Buffer.from(a), Buffer.from(b));
  }
}
