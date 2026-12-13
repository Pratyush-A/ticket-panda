import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { SESSION_EXPIRED, TOKEN_KEY } from '../api';
import * as endpoints from '../api/endpoints';
import type { User } from '../api/types';

interface AuthState {
  user: User | null;
  /** False while we are checking a stored token, so screens do not flash the login page. */
  ready: boolean;
  /** Customers: finish signing up or logging in with the code that was sent. */
  verifyCode: (purpose: endpoints.Purpose, phone: string, code: string, name?: string) => Promise<void>;
  /** Staff: email and password. */
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(() => !localStorage.getItem(TOKEN_KEY));

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    setUser(null);
  }, []);

  // On first load, ask the server who the stored token belongs to.
  useEffect(() => {
    if (!localStorage.getItem(TOKEN_KEY)) return;
    endpoints
      .me()
      .then((r) => setUser(r.user))
      .catch(() => localStorage.removeItem(TOKEN_KEY))
      .finally(() => setReady(true));
  }, []);

  // Any request the server refuses with 401 ends the session everywhere.
  useEffect(() => {
    window.addEventListener(SESSION_EXPIRED, logout);
    return () => window.removeEventListener(SESSION_EXPIRED, logout);
  }, [logout]);

  const value = useMemo<AuthState>(() => {
    const start = (result: { token: string; user: User }) => {
      localStorage.setItem(TOKEN_KEY, result.token);
      setUser(result.user);
    };
    return {
      user,
      ready,
      logout,
      login: async (email, password) => start(await endpoints.login(email, password)),
      verifyCode: async (purpose, phone, code, name) => start(await endpoints.verifyCode(purpose, phone, code, name)),
    };
  }, [user, ready, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider');
  return value;
}
