/** Reads settings from the environment in one place so the rest of the code never touches process.env. */
export interface Config {
  databaseUrl: string;
  jwtSecret: string;
  bcryptRounds: number;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const databaseUrl = env.DATABASE_URL;
  const jwtSecret = env.JWT_SECRET;
  if (!databaseUrl) throw new Error('DATABASE_URL is required');
  if (!jwtSecret) throw new Error('JWT_SECRET is required');
  return { databaseUrl, jwtSecret, bcryptRounds: Number(env.BCRYPT_ROUNDS ?? 10) };
}
