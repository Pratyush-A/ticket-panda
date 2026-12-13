import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { HttpError } from './common/errors.js';
import { errorHandler } from './common/error-handler.js';
import type { Config } from './config/env.js';
import type { Db } from './db/pool.js';
import { BookingsRepo } from './repositories/bookings.repo.js';
import { EventsRepo } from './repositories/events.repo.js';
import { UsersRepo } from './repositories/users.repo.js';
import { authRoutes } from './routes/auth.routes.js';
import { bookingsRoutes } from './routes/bookings.routes.js';
import { eventsRoutes } from './routes/events.routes.js';
import { AuthService } from './services/auth.service.js';
import { BookingsService } from './services/bookings.service.js';
import { EventsService } from './services/events.service.js';

export interface AppDeps {
  db: Db;
  config: Config;
}

/** Wires repositories, services and routes together. Separate from server.ts so tests need no open port. */
export function createApp({ db, config }: AppDeps): Express {
  const app = express();
  // helmet adds the standard security headers and removes x-powered-by.
  app.use(helmet());
  // Only the listed frontend origins may call the API from a browser.
  app.use(cors({ origin: config.corsOrigins }));
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  const auth = new AuthService(new UsersRepo(db), config);
  app.use('/api/auth', authRoutes(auth, config.jwtSecret));

  const events = new EventsService(new EventsRepo(db));
  const bookings = new BookingsService(new BookingsRepo(db));
  app.use('/api/events', eventsRoutes(events, bookings, config.jwtSecret));
  app.use('/api/bookings', bookingsRoutes(bookings, config.jwtSecret));

  app.use('/api', (_req, _res, next) => next(new HttpError(404, 'Not found')));
  app.use(errorHandler);
  return app;
}
