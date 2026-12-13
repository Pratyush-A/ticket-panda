import express, { type Express } from 'express';
import { errorHandler } from './common/error-handler.js';
import type { Config } from './config/env.js';
import type { Db } from './db/pool.js';
import { UsersRepo } from './repositories/users.repo.js';
import { authRoutes } from './routes/auth.routes.js';
import { AuthService } from './services/auth.service.js';

export interface AppDeps {
  db: Db;
  config: Config;
}

/** Wires repositories, services and routes together. Separate from server.ts so tests need no open port. */
export function createApp({ db, config }: AppDeps): Express {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  const auth = new AuthService(new UsersRepo(db), config);
  app.use('/api/auth', authRoutes(auth, config.jwtSecret));

  app.use(errorHandler);
  return app;
}
