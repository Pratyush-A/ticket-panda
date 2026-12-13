import type { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { HttpError } from '../common/errors.js';

export interface AuthedUser {
  id: number;
  role: 'USER' | 'ADMIN';
}

declare module 'express-serve-static-core' {
  interface Request {
    user?: AuthedUser;
  }
}

/** Requires a valid "Authorization: Bearer <token>" header and puts the user on the request. */
export const authenticate =
  (jwtSecret: string): RequestHandler =>
  (req, _res, next) => {
    const header = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    try {
      const payload = jwt.verify(token, jwtSecret) as jwt.JwtPayload;
      req.user = { id: Number(payload.sub), role: payload.role };
      next();
    } catch {
      next(new HttpError(401, 'Please log in'));
    }
  };
