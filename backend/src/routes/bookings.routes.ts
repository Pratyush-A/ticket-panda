import { Router } from 'express';
import { parseId } from '../common/validate.js';
import { authenticate } from '../middleware/authenticate.js';
import type { BookingsService } from '../services/bookings.service.js';

export function bookingsRoutes(bookings: BookingsService, jwtSecret: string): Router {
  const router = Router();
  router.use(authenticate(jwtSecret));

  router.get('/me', async (req, res, next) => {
    try {
      res.json({ bookings: await bookings.mine(req.user!.id) });
    } catch (e) { next(e); }
  });

  router.post('/:id/cancel', async (req, res, next) => {
    try {
      res.json({ booking: await bookings.cancel(req.user!.id, parseId(req.params.id)) });
    } catch (e) { next(e); }
  });

  return router;
}
