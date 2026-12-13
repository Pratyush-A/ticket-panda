import { Router } from 'express';
import { z } from 'zod';
import { parse } from '../common/validate.js';
import type { AuthService } from '../services/auth.service.js';
import type { OtpService } from '../services/otp.service.js';
import { authenticate } from '../middleware/authenticate.js';

const purpose = z.enum(['signup', 'login']);
const requestSchema = z.object({
  purpose,
  phone: z.string().trim().min(1, 'Enter your mobile number').max(30, 'Enter a valid mobile number'),
  name: z.string().optional(),
});
const verifySchema = z.object({
  purpose,
  phone: z.string().trim().min(1, 'Enter your mobile number').max(30, 'Enter a valid mobile number'),
  code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code'),
});
// The admin's password login. Customers never have a password.
const loginSchema = z.object({ email: z.string().trim().min(1), password: z.string().min(1) });

export function authRoutes(auth: AuthService, otp: OtpService, jwtSecret: string): Router {
  const router = Router();

  router.post('/otp/request', async (req, res, next) => {
    try {
      const { purpose, phone, name } = parse(requestSchema, req.body);
      res.status(202).json(await otp.requestCode(purpose, phone, name));
    } catch (e) { next(e); }
  });

  router.post('/otp/verify', async (req, res, next) => {
    try {
      const { purpose, phone, code } = parse(verifySchema, req.body);
      const result = await otp.verifyCode(purpose, phone, code);
      res.status(purpose === 'signup' ? 201 : 200).json(result);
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
