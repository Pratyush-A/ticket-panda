import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { HttpError } from '../common/errors.js';
import type { Config } from '../config/env.js';
import type { UserRow, UsersRepo } from '../repositories/users.repo.js';

export interface PublicUser {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  role: 'USER' | 'ADMIN';
}

export interface AuthResult {
  token: string;
  user: PublicUser;
}

const toPublic = (u: UserRow): PublicUser => ({ id: u.id, name: u.name, email: u.email, phone: u.phone, role: u.role });

export class AuthService {
  constructor(
    private readonly users: UsersRepo,
    private readonly config: Config,
  ) {}

  /** Password login, for the admin only. Customers have no password and use a code instead. */
  async login(email: string, password: string): Promise<AuthResult> {
    const user = await this.users.findByEmail(email);
    // One message for "no such email" and "wrong password", so nobody can probe which emails exist.
    const ok = user?.password_hash ? await bcrypt.compare(password, user.password_hash) : false;
    if (!user || !ok) throw new HttpError(401, 'Email or password is incorrect');
    return this.issueSession(user);
  }

  async me(userId: number): Promise<PublicUser> {
    const user = await this.users.findById(userId);
    if (!user) throw new HttpError(401, 'Please log in again');
    return toPublic(user);
  }

  /** A signed token and the public view of the user, once someone has proved who they are. */
  issueSession(user: UserRow): AuthResult {
    const token = jwt.sign({ sub: String(user.id), role: user.role }, this.config.jwtSecret, { expiresIn: '7d' });
    return { token, user: toPublic(user) };
  }
}
