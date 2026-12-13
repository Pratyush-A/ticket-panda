import express, { type Express } from 'express';

/** Builds the Express app. Kept separate from server.ts so tests can use it without opening a port. */
export function createApp(): Express {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  return app;
}
