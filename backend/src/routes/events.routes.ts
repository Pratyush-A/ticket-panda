import { Router } from 'express';
import { parse, parseId } from '../common/validate.js';
import { HttpError } from '../common/errors.js';
import { addSeatsSchema, bookSchema, changeEventSchema, createEventSchema, searchSchema } from '../events/schema.js';
import { authenticate } from '../middleware/authenticate.js';
import { requireAdmin } from '../middleware/require-admin.js';
import type { BookingsService } from '../services/bookings.service.js';
import type { EventsService } from '../services/events.service.js';

export function eventsRoutes(events: EventsService, bookings: BookingsService, jwtSecret: string): Router {
  const router = Router();

  // Public: an <img> tag cannot send a login token. It holds only a picture the admin chose to show.
  router.get('/:id/thumbnail', async (req, res, next) => {
    try {
      const image = await events.thumbnail(parseId(req.params.id));
      if (!image) throw new HttpError(404, 'No thumbnail');
      res
        .set({
          'Content-Type': image.type,
          // The website and the API live on different addresses, and the default security header would block the picture.
          'Cross-Origin-Resource-Policy': 'cross-origin',
          'X-Content-Type-Options': 'nosniff',
          'Cache-Control': 'public, max-age=3600',
        })
        .send(image.data);
    } catch (e) { next(e); }
  });

  router.use(authenticate(jwtSecret));

  router.post('/', requireAdmin, async (req, res, next) => {
    try {
      res.status(201).json({ event: await events.create(parse(createEventSchema, req.body)) });
    } catch (e) { next(e); }
  });

  router.get('/', async (_req, res, next) => {
    try {
      res.json({ events: await events.search({}) });
    } catch (e) { next(e); }
  });

  // These must come before "/:id" routes or "search" and "filters" would be read as ids.
  router.get('/search', async (req, res, next) => {
    try {
      res.json({ events: await events.search(parse(searchSchema, req.query)) });
    } catch (e) { next(e); }
  });

  router.get('/filters', async (_req, res, next) => {
    try {
      res.json(await events.filterOptions());
    } catch (e) { next(e); }
  });

  // Movies only: the three layers and which seats are taken, so the seat map can be drawn.
  router.get('/:id/seats', async (req, res, next) => {
    try {
      res.json({ seatMap: await events.seatMap(parseId(req.params.id)) });
    } catch (e) { next(e); }
  });

  router.put('/:id', requireAdmin, async (req, res, next) => {
    try {
      const id = parseId(req.params.id);
      res.json({ event: await events.update(id, parse(changeEventSchema, req.body)) });
    } catch (e) { next(e); }
  });

  router.delete('/:id', requireAdmin, async (req, res, next) => {
    try {
      await events.delete(parseId(req.params.id));
      res.status(204).end();
    } catch (e) { next(e); }
  });

  router.post('/:id/book', async (req, res, next) => {
    try {
      const id = parseId(req.params.id);
      const { sectionId, tickets, seats } = parse(bookSchema, req.body);
      const made = await bookings.book(req.user!.id, id, sectionId, tickets, seats);
      // `booking` is the first line (the only one for a single section); `bookings` has every line.
      res.status(201).json({ booking: made[0], bookings: made });
    } catch (e) { next(e); }
  });

  router.post('/:id/add-seats', requireAdmin, async (req, res, next) => {
    try {
      const id = parseId(req.params.id);
      const { sectionId, seats } = parse(addSeatsSchema, req.body);
      res.json({ event: await events.addSeats(id, sectionId, seats) });
    } catch (e) { next(e); }
  });

  return router;
}
