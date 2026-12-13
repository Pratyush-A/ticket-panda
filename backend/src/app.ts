import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { HttpError } from './common/errors.js';
import { errorHandler } from './common/error-handler.js';
import type { Config } from './config/env.js';
import type { Db } from './db/pool.js';
import { BookingsRepo } from './repositories/bookings.repo.js';
import { EventsRepo } from './repositories/events.repo.js';
import { OtpRepo } from './repositories/otp.repo.js';
import { UsersRepo } from './repositories/users.repo.js';
import { ConsoleSender, TableFoundrySender, type OtpSender } from './otp/sender.js';
import { authRoutes } from './routes/auth.routes.js';
import { bookingsRoutes } from './routes/bookings.routes.js';
import { eventsRoutes } from './routes/events.routes.js';
import { AuthService } from './services/auth.service.js';
import { BookingsService } from './services/bookings.service.js';
import { EventsService } from './services/events.service.js';
import { OtpService } from './services/otp.service.js';

export interface AppDeps {
  db: Db;
  config: Config;
  /** Tests pass a fake. Otherwise the TableFoundry service is used, or the console when there are no credentials (never in production). */
  otpSender?: OtpSender;
}

/** Wires repositories, services and routes together. Separate from server.ts so tests need no open port. */
export function createApp({ db, config, otpSender }: AppDeps): Express {
  const app = express();
  // helmet adds the standard security headers and removes x-powered-by.
  app.use(helmet());
  // Only the listed frontend origins may call the API from a browser.
  app.use(cors({ origin: config.corsOrigins }));
  // Large enough for an event thumbnail sent as a data address (limited to 300 KB of image).
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  const users = new UsersRepo(db);
  const auth = new AuthService(users, config);
  const sender = otpSender ?? (config.otpUrl && config.otpKey ? new TableFoundrySender(config.otpUrl, config.otpKey) : new ConsoleSender());
  const otp = new OtpService(new OtpRepo(db), users, auth, sender, config);
  app.use('/api/auth', authRoutes(auth, otp, config.jwtSecret));

  const events = new EventsService(new EventsRepo(db));
  const bookings = new BookingsService(new BookingsRepo(db));
  app.use('/api/events', eventsRoutes(events, bookings, config.jwtSecret));
  app.use('/api/bookings', bookingsRoutes(bookings, config.jwtSecret));

  app.use('/api', (_req, _res, next) => next(new HttpError(404, 'Not found')));
  app.use(errorHandler);
  return app;
}
