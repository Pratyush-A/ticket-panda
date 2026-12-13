import { Router } from 'express';
import { z } from 'zod';
import { parse } from '../common/validate.js';
import type { AuthService } from '../services/auth.service.js';
import { authenticate } from '../middleware/authenticate.js';

const registerSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(100),
  email: z.string().trim().email('Enter a valid email').max(254),
  password: z.string().min(8, 'Use at least 8 characters').max(200),
});
const loginSchema = z.object({ email: z.string().trim().min(1), password: z.string().min(1) });

export function authRoutes(auth: AuthService, jwtSecret: string): Router {
  const router = Router();

  router.post('/register', async (req, res, next) => {
    try {
      const { name, email, password } = parse(registerSchema, req.body);
      res.status(201).json(await auth.register(name, email, password));
    } catch (e) { next(e); }
  });

  router.post('/login', async (req, res, next) => {
    try {
      const { email, password } = parse(loginSchema, req.body);
      res.json(await auth.login(email, password));
    } catch (e) { next(e); }
  });

  router.get('/me', authenticate(jwtSecret), async (req, res, next) => {
    try {
      res.json({ user: await auth.me(req.user!.id) });
    } catch (e) { next(e); }
  });

  return router;
}
