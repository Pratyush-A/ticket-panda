import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { Button } from '../ui/Button';
import { Field } from '../ui/Field';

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
    <main className="mx-auto max-w-md px-4 py-10">
      <p className="mb-6 text-xl font-bold text-pine">TicketPanda</p>
      <h1 className="mb-1 text-3xl font-bold">{isLogin ? 'Log in' : 'Create your account'}</h1>
      <p className="mb-6 text-muted">{isLogin ? 'Pick up where you left off.' : 'Book your seats in a minute.'}</p>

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
          <p role="alert" className="text-sm font-semibold text-danger">
            {message}
          </p>
        )}
        <Button type="submit" busy={busy} busyLabel={isLogin ? 'Logging in…' : 'Creating account…'} className="w-full">
          {isLogin ? 'Log in' : 'Create account'}
        </Button>
      </form>

      <p className="mt-6 text-muted">
        {isLogin ? 'New here? ' : 'Already have an account? '}
        <Link to={isLogin ? '/register' : '/login'} className="inline-flex min-h-11 items-center font-semibold text-pine underline">
          {isLogin ? 'Create an account' : 'Log in'}
        </Link>
      </p>
    </main>
  );
}
