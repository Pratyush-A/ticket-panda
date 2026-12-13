import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { HttpError } from '../common/errors.js';
import type { Config } from '../config/env.js';
import type { UserRow, UsersRepo } from '../repositories/users.repo.js';

export interface PublicUser {
  id: number;
  name: string;
  email: string;
  role: 'USER' | 'ADMIN';
}

export interface AuthResult {
  token: string;
  user: PublicUser;
}

const toPublic = (u: UserRow): PublicUser => ({ id: u.id, name: u.name, email: u.email, role: u.role });

export class AuthService {
  constructor(
    private readonly users: UsersRepo,
    private readonly config: Config,
  ) {}

  async register(name: string, email: string, password: string): Promise<AuthResult> {
    const hash = await bcrypt.hash(password, this.config.bcryptRounds);
    const user = await this.users.create(name, email, hash);
    if (!user) throw new HttpError(409, 'An account with this email already exists');
    return { token: this.sign(user), user: toPublic(user) };
  }

  async login(email: string, password: string): Promise<AuthResult> {
    const user = await this.users.findByEmail(email);
    // One message for "no such email" and "wrong password", so nobody can probe which emails exist.
    const ok = user ? await bcrypt.compare(password, user.password_hash) : false;
    if (!user || !ok) throw new HttpError(401, 'Email or password is incorrect');
    return { token: this.sign(user), user: toPublic(user) };
  }

  async me(userId: number): Promise<PublicUser> {
    const user = await this.users.findById(userId);
    if (!user) throw new HttpError(401, 'Please log in again');
    return toPublic(user);
  }

  private sign(user: UserRow): string {
    return jwt.sign({ sub: String(user.id), role: user.role }, this.config.jwtSecret, { expiresIn: '7d' });
  }
}
