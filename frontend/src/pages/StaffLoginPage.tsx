import { useState, type FormEvent } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { Button } from '../ui/Button';
import { Field } from '../ui/Field';
import { AuthLayout } from './AuthLayout';

/** Staff (the admin) keep an email and password. Customers use a code and never see a password box. */
export default function StaffLoginPage() {
  const { user, login } = useAuth();
  const [form, setForm] = useState({ email: '', password: '' });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});

  if (user) return <Navigate to="/" replace />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage('');
    setFields({});
    try {
      await login(form.email, form.password);
    } catch (err) {
      const apiError = err as ApiError;
      setMessage(apiError.message ?? 'Something went wrong. Please try again.');
      setFields(apiError.fields ?? {});
      setBusy(false);
    }
  }

  return (
    <AuthLayout>
      <h1 className="text-2xl font-semibold">Staff log in</h1>
      <p className="mb-5 mt-1 text-ink-2">For people who manage events.</p>
      <form onSubmit={submit} noValidate className="space-y-4">
        <Field label="Email" name="email" type="email" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} error={fields.email} />
        <Field label="Password" name="password" type="password" autoComplete="current-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} error={fields.password} />
        {message && (
          <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger">
            {message}
          </p>
        )}
        <Button type="submit" busy={busy} busyLabel="Logging in…" className="w-full">
          Log in
        </Button>
      </form>
      <p className="mt-6 text-ink-2">
        <Link to="/login" className="inline-flex min-h-11 items-center font-medium text-pine underline">
          Customer log in
        </Link>
      </p>
    </AuthLayout>
  );
}
