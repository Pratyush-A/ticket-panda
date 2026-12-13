import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { Button } from '../ui/Button';
import { Field } from '../ui/Field';
import { Panda } from '../ui/Panda';

/** Login and register share one layout; only the fields and wording differ. */
export default function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const isLogin = mode === 'login';
  const { user, login, register } = useAuth();
  const location = useLocation();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});

  if (user) return <Navigate to={(location.state as { from?: string } | null)?.from ?? '/'} replace />;

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: e.target.value });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage('');
    setFields({});
    try {
      if (isLogin) await login(form.email, form.password);
      else await register(form.name, form.email, form.password);
    } catch (err) {
      const apiError = err as ApiError;
      setMessage(apiError.message ?? 'Something went wrong. Please try again.');
      setFields(apiError.fields ?? {});
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login-scene flex min-h-dvh flex-col text-ink sm:items-center sm:px-6 sm:pt-[clamp(24px,8vh,96px)]">
      <div className="mx-auto flex w-full max-w-md flex-col pb-40 sm:pb-0">
        <div className="flex items-center gap-3 px-6 pb-8 pt-10 sm:px-0">
          <Panda size={64} />
          <div>
            <p className="text-lg font-semibold">TicketPanda</p>
            <p>Gigs, plays, sports and more near you.</p>
          </div>
        </div>
        <div className="mx-4 rounded-2xl bg-card px-6 pb-8 pt-7 ring-1 ring-ink/10 sm:mx-0">
          <h1 className="text-2xl font-semibold">{isLogin ? 'Log in' : 'Create your account'}</h1>
          <p className="mb-5 mt-1 text-ink-2">{isLogin ? 'Pick up where you left off.' : 'Book your seats in a minute.'}</p>

          <form onSubmit={submit} noValidate className="space-y-4">
            {!isLogin && <Field label="Name" name="name" autoComplete="name" value={form.name} onChange={set('name')} error={fields.name} />}
            <Field label="Email" name="email" type="email" autoComplete="email" value={form.email} onChange={set('email')} error={fields.email} />
            <Field
              label="Password"
              name="password"
              type="password"
              autoComplete={isLogin ? 'current-password' : 'new-password'}
              value={form.password}
              onChange={set('password')}
              error={fields.password}
              hint={isLogin ? undefined : 'At least 8 characters'}
            />
            {message && (
              <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger">
                {message}
              </p>
            )}
            <Button type="submit" busy={busy} busyLabel={isLogin ? 'Logging in…' : 'Creating account…'} className="w-full">
              {isLogin ? 'Log in' : 'Create account'}
            </Button>
          </form>

          <p className="mt-6 text-ink-2">
            {isLogin ? 'New here? ' : 'Already have an account? '}
            <Link to={isLogin ? '/register' : '/login'} className="inline-flex min-h-11 items-center font-medium text-pine underline">
              {isLogin ? 'Create an account' : 'Log in'}
            </Link>
          </p>
        </div>
      </div>
    </main>
  );
}
