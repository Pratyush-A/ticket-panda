/** Reads settings from the environment in one place so the rest of the code never touches process.env. */
export interface Config {
  databaseUrl: string;
  jwtSecret: string;
  bcryptRounds: number;
  /** Websites allowed to call the API from a browser. */
  corsOrigins: string[];
  isProduction: boolean;
  /** The TableFoundry OTP service address (ends in /send) and its key. Both stay on the server. */
  otpUrl?: string;
  otpKey?: string;
}

const MIN_SECRET_LENGTH = 32;
const PLACEHOLDER_SECRET = /change[-_ ]?me|placeholder|your[-_ ]?secret|example|default/i;
const SWITCH_ON = new Set(['1', 'true', 'yes', 'on']);

/** Production must not run with settings that are only safe on a developer's laptop. */
function assertProductionSafe(env: NodeJS.ProcessEnv, jwtSecret: string, corsOrigins: string[], otpUrl?: string, otpKey?: string): void {
  if (jwtSecret.length < MIN_SECRET_LENGTH || PLACEHOLDER_SECRET.test(jwtSecret)) {
    throw new Error(`JWT_SECRET must be a real random value of at least ${MIN_SECRET_LENGTH} characters in production`);
  }
  if (corsOrigins.length === 0 || corsOrigins.includes('*')) {
    throw new Error('CORS_ORIGINS must list the frontend address(es) in production, and cannot be *');
  }
  // Customers log in with a WhatsApp code, so without the service nobody could get in.
  if (!otpUrl) throw new Error('OTP_URL is required in production');
  if (!otpUrl.startsWith('https://')) throw new Error('OTP_URL must be an https address');
  if (!otpKey) throw new Error('OTP_KEY is required in production');
  for (const [key, value] of Object.entries(env)) {
    if (key.startsWith('DEMO_') && SWITCH_ON.has((value ?? '').toLowerCase())) {
      throw new Error(`${key} is a demo switch and must be off in production`);
    }
  }
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const databaseUrl = env.DATABASE_URL;
  const jwtSecret = env.JWT_SECRET;
  if (!databaseUrl) throw new Error('DATABASE_URL is required');
  if (!jwtSecret) throw new Error('JWT_SECRET is required');

  const corsOrigins = (env.CORS_ORIGINS ?? '').split(',').map((o) => o.trim()).filter(Boolean);
  const isProduction = env.NODE_ENV === 'production';
  // A stray space or newline pasted into a dashboard would otherwise break the address or the key.
  const otpUrl = env.OTP_URL?.trim() || undefined;
  const otpKey = env.OTP_KEY?.trim() || undefined;
  if (isProduction) assertProductionSafe(env, jwtSecret, corsOrigins, otpUrl, otpKey);

  return { databaseUrl, jwtSecret, bcryptRounds: Number(env.BCRYPT_ROUNDS ?? 10), corsOrigins, isProduction, otpUrl, otpKey };
}
