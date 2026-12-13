import { useEffect, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { requestCode } from '../api/endpoints';
import { ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { Button } from '../ui/Button';
import { Field } from '../ui/Field';
import { AuthLayout } from './AuthLayout';

/** Seconds a person must wait before asking for another code. The server enforces it too. */
const RESEND_AFTER = 30;

/** "45 seconds", or "10 minutes" once it is a minute or more. */
function waitText(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.ceil(seconds / 60);
  return `${minutes} minute${minutes === 1 ? '' : 's'}`;
}

/** Log in and create account share one layout: first the mobile number, then the code sent to it on WhatsApp. */
export default function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const isLogin = mode === 'login';
  const purpose = isLogin ? 'login' : 'signup';
  const { user, verifyCode } = useAuth();
  const location = useLocation();
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [form, setForm] = useState({ name: '', phone: '', code: '' });
  // True when a login used a number with no account: the code was sent, and the person now gives a name to create one.
  const [newAccount, setNewAccount] = useState(false);
  const creating = !isLogin || newAccount;
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  // The wait ends at a fixed time, and a clock tick once a second keeps the screen up to date.
  const [until, setUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const wait = Math.max(0, Math.ceil((until - now) / 1000));
  const setWait = (seconds: number) => {
    setNow(Date.now());
    setUntil(Date.now() + seconds * 1000);
  };
  useEffect(() => {
    if (until <= Date.now()) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [until]);

  if (user) return <Navigate to={(location.state as { from?: string } | null)?.from ?? '/'} replace />;

  function fail(err: unknown) {
    const apiError = err as ApiError;
    setMessage(apiError.message ?? 'Something went wrong. Please try again.');
    setFields(apiError.fields ?? {});
    return apiError;
  }

  /** Asks for a code. Returns true if one was sent. */
  async function sendCode(): Promise<boolean> {
    setBusy(true);
    setMessage('');
    setFields({});
    try {
      const answer = await requestCode(purpose, form.phone, isLogin ? undefined : form.name);
      setNewAccount(isLogin && answer.newAccount);
      setWait(RESEND_AFTER);
      return true;
    } catch (err) {
      const apiError = fail(err);
      if (apiError.retryAfterSeconds) setWait(apiError.retryAfterSeconds);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function submitPhone(e: FormEvent) {
    e.preventDefault();
    if (await sendCode()) {
      setForm((f) => ({ ...f, code: '' }));
      setStep('code');
    }
  }

  async function submitCode(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage('');
    setFields({});
    try {
      await verifyCode(purpose, form.phone, form.code, isLogin && newAccount ? form.name : undefined);
    } catch (err) {
      fail(err);
      setBusy(false);
    }
  }

  return (
    <AuthLayout>
      <h1 className="text-2xl font-semibold">{isLogin ? 'Log in' : 'Create your account'}</h1>
      <p className="mb-5 mt-1 text-ink-2">{isLogin ? 'Pick up where you left off.' : 'Book your seats in a minute.'}</p>

      {step === 'phone' ? (
        <form onSubmit={submitPhone} noValidate className="space-y-4">
          {!isLogin && <Field label="Name" name="name" autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} error={fields.name} />}
          <Field
            label="Mobile number"
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            error={fields.phone}
            hint="We will send a 6-digit code on WhatsApp"
          />
          {message && !fields.phone && !fields.name && <Alert>{message}</Alert>}
          {wait > 0 && <p className="text-sm text-ink-2">You can try again in {waitText(wait)}.</p>}
          <Button type="submit" busy={busy} busyLabel="Sending code…" disabled={wait > 0} className="w-full">
            Send code
          </Button>
        </form>
      ) : (
        <form onSubmit={submitCode} noValidate className="space-y-4">
          <p className="text-ink-2">
            We sent a code to <span className="font-semibold text-ink">{form.phone}</span> on WhatsApp.
          </p>
          {isLogin && newAccount && (
            <>
              <p className="rounded-xl bg-raised px-3 py-2 text-sm text-ink-2">There is no account with this number yet. Tell us your name and enter the code to create one.</p>
              <Field label="Your name" name="name" autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} error={fields.name} />
            </>
          )}
          <Field
            label="6-digit code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={form.code}
            onChange={(e) => setForm({ ...form, code: e.target.value.replace(/\D/g, '').slice(0, 6) })}
            error={fields.code}
          />
          {message && !fields.code && !fields.name && <Alert>{message}</Alert>}
          <Button type="submit" busy={busy} busyLabel={creating ? 'Creating account…' : 'Logging in…'} className="w-full">
            {creating ? 'Create account' : 'Log in'}
          </Button>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button variant="secondary" disabled={wait > 0 || busy} onClick={() => void sendCode()}>
              {wait > 0 ? `Resend code in ${waitText(wait)}` : 'Resend code'}
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setStep('phone');
                setUntil(0); // the wait belongs to the old number
                setMessage('');
                setFields({});
              }}
            >
              Use a different number
            </Button>
          </div>
        </form>
      )}

      <p className="mt-6 text-ink-2">
        {isLogin ? 'New here? ' : 'Already have an account? '}
        <Link to={isLogin ? '/register' : '/login'} className="inline-flex min-h-11 items-center font-medium text-pine underline">
          {isLogin ? 'Create an account' : 'Log in'}
        </Link>
      </p>
      {isLogin && (
        <p className="text-ink-2">
          <Link to="/login/staff" className="inline-flex min-h-11 items-center text-sm underline">
            Staff? Log in with a password
          </Link>
        </p>
      )}
    </AuthLayout>
  );
}

function Alert({ children }: { children: string }) {
  return (
    <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger">
      {children}
    </p>
  );
}
