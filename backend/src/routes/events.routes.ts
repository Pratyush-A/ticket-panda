import { Router } from 'express';
import { z } from 'zod';
import { parse, parseId } from '../common/validate.js';
import { authenticate } from '../middleware/authenticate.js';
import { requireAdmin } from '../middleware/require-admin.js';
import type { BookingsService } from '../services/bookings.service.js';
import type { EventsService } from '../services/events.service.js';

const CATEGORIES = ['concert', 'conference', 'sports', 'theatre'] as const;

const text = (label: string, max = 200) => z.string().trim().min(1, `${label} is required`).max(max);
const whole = (label: string) => z.number({ error: `${label} must be a whole number` }).int(`${label} must be a whole number`).min(0, `${label} cannot be negative`);
const when = z.iso.datetime({ offset: true, error: 'Use a date and time like 2026-12-25T18:30:00Z' });

const eventSchema = z.object({
  code: text('Code', 40),
  name: text('Name'),
  venue: text('Venue'),
  category: z.enum(CATEGORIES, { error: `Category must be one of: ${CATEGORIES.join(', ')}` }),
  startsAt: when,
  pricePaise: whole('Price'),
  seatsAvailable: whole('Seats'),
});

// Seats are deliberately not editable here: only add-seats and bookings change them.
const changesSchema = eventSchema.omit({ seatsAvailable: true }).partial();

const addSeatsSchema = z.object({
  seats: z.number({ error: 'Seats must be a whole number' }).int('Seats must be a whole number').min(1, 'Add at least 1 seat'),
});

const searchSchema = z.object({
  name: z.string().trim().optional(),
  venue: z.string().trim().optional(),
  category: z.enum(CATEGORIES).optional(),
  from: when.optional(),
  to: when.optional(),
  minPrice: z.coerce.number().int().min(0).optional(),
  maxPrice: z.coerce.number().int().min(0).optional(),
});

const bookSchema = z.object({
  tickets: z.number({ error: 'Tickets must be a whole number' }).int('Tickets must be a whole number').min(1, 'Book at least 1 ticket'),
});

export function eventsRoutes(events: EventsService, bookings: BookingsService, jwtSecret: string): Router {
  const router = Router();
  router.use(authenticate(jwtSecret));

  router.post('/', requireAdmin, async (req, res, next) => {
    try {
      res.status(201).json({ event: await events.create(parse(eventSchema, req.body)) });
    } catch (e) { next(e); }
  });

  router.get('/', async (_req, res, next) => {
    try {
      res.json({ events: await events.search({}) });
    } catch (e) { next(e); }
  });

  // Must come before "/:id" or "search" would be read as an id.
  router.get('/search', async (req, res, next) => {
    try {
      res.json({ events: await events.search(parse(searchSchema, req.query)) });
    } catch (e) { next(e); }
  });

  router.put('/:id', requireAdmin, async (req, res, next) => {
    try {
      const id = parseId(req.params.id);
      res.json({ event: await events.update(id, parse(changesSchema, req.body)) });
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
      const { tickets } = parse(bookSchema, req.body);
      res.status(201).json({ booking: await bookings.book(req.user!.id, id, tickets) });
    } catch (e) { next(e); }
  });

  router.post('/:id/add-seats', requireAdmin, async (req, res, next) => {
    try {
      const id = parseId(req.params.id);
      const { seats } = parse(addSeatsSchema, req.body);
      res.json({ event: await events.addSeats(id, seats) });
    } catch (e) { next(e); }
  });

  return router;
}
