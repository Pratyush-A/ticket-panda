import type { RequestHandler } from 'express';
import { HttpError } from '../common/errors.js';

/** Use after authenticate. Normal users get 403. */
export const requireAdmin: RequestHandler = (req, _res, next) => {
  if (req.user?.role !== 'ADMIN') return next(new HttpError(403, 'Admins only'));
  next();
};
