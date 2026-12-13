import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { act } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { asha, boss, mockFetch, renderApp, TOKEN_KEY } from './test/utils';

describe('signing in and out', () => {
  it('sends a logged-out visitor to the login page', async () => {
    mockFetch({});
    renderApp('/');
    expect(await screen.findByRole('heading', { level: 1, name: 'Log in' })).toBeInTheDocument();
  });

  const ok = { status: 202, body: { sent: true, expiresInSeconds: 300, resendAfterSeconds: 30 } };

  it('logs in with a phone number and a code, remembers the token and lands on the events page', async () => {
    const fetchMock = mockFetch({
      'POST /api/auth/otp/request': () => ok,
      'POST /api/auth/otp/verify': () => ({ body: { token: 'abc', user: asha } }),
    });
    renderApp('/login');
    await userEvent.type(await screen.findByLabelText('Mobile number'), '98765 43210');
    await userEvent.click(screen.getByRole('button', { name: 'Send code' }));
    expect(await screen.findByText(/we sent a code to/i)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('6-digit code'), '123456');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Upcoming events' })).toBeInTheDocument();
    expect(localStorage.getItem(TOKEN_KEY)).toBe('abc');
    expect(JSON.parse(String(fetchMock.mock.calls[0]![1]!.body))).toEqual({ purpose: 'login', phone: '98765 43210' });
    expect(JSON.parse(String(fetchMock.mock.calls[1]![1]!.body))).toEqual({ purpose: 'login', phone: '98765 43210', code: '123456' });
  });

  it('treats a login with a new number as a sign-up: the code is sent, a name is asked for and the account is made', async () => {
    const fetchMock = mockFetch({
      'POST /api/auth/otp/request': () => ({ status: 202, body: { sent: true, expiresInSeconds: 300, resendAfterSeconds: 30, newAccount: true } }),
      'POST /api/auth/otp/verify': () => ({ status: 201, body: { token: 'new', user: asha } }),
    });
    renderApp('/login');
    await userEvent.type(await screen.findByLabelText('Mobile number'), '90000 00000');
    await userEvent.click(screen.getByRole('button', { name: 'Send code' }));
    expect(await screen.findByText(/we sent a code to/i)).toBeInTheDocument();
    expect(screen.getByText(/no account with this number yet/i)).toBeInTheDocument();
    // The name box only appears for a new number, next to the code.
    await userEvent.type(screen.getByLabelText('Your name'), 'Ravi Kumar');
    await userEvent.type(screen.getByLabelText('6-digit code'), '123456');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Upcoming events' })).toBeInTheDocument();
    expect(JSON.parse(String(fetchMock.mock.calls[1]![1]!.body))).toEqual({ purpose: 'login', phone: '90000 00000', code: '123456', name: 'Ravi Kumar' });
    expect(localStorage.getItem(TOKEN_KEY)).toBe('new');
  });

  it('does not ask a returning customer for a name', async () => {
    mockFetch({ 'POST /api/auth/otp/request': () => ({ status: 202, body: { sent: true, expiresInSeconds: 300, resendAfterSeconds: 30, newAccount: false } }) });
    renderApp('/login');
    await userEvent.type(await screen.findByLabelText('Mobile number'), '9876543210');
    await userEvent.click(screen.getByRole('button', { name: 'Send code' }));
    await screen.findByLabelText('6-digit code');
    expect(screen.queryByLabelText('Your name')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Log in' })).toBeInTheDocument();
  });

  it('shows the name problem next to the name box when it is missing', async () => {
    mockFetch({
      'POST /api/auth/otp/request': () => ({ status: 202, body: { sent: true, expiresInSeconds: 300, resendAfterSeconds: 30, newAccount: true } }),
      'POST /api/auth/otp/verify': () => ({ status: 400, body: { error: 'Please fix the highlighted fields', fields: { name: 'Enter your name to create your account' } } }),
    });
    renderApp('/login');
    await userEvent.type(await screen.findByLabelText('Mobile number'), '9000000000');
    await userEvent.click(screen.getByRole('button', { name: 'Send code' }));
    await userEvent.type(await screen.findByLabelText('6-digit code'), '123456');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByText('Enter your name to create your account')).toBeInTheDocument();
  });

  it('only accepts digits in the code box, up to six', async () => {
    mockFetch({ 'POST /api/auth/otp/request': () => ok });
    renderApp('/login');
    await userEvent.type(await screen.findByLabelText('Mobile number'), '9876543210');
    await userEvent.click(screen.getByRole('button', { name: 'Send code' }));
    await userEvent.type(await screen.findByLabelText('6-digit code'), '12 a3-45678');
    expect(screen.getByLabelText('6-digit code')).toHaveValue('123456');
  });

  it('shows the server message for a wrong code, stays on the code step and stores nothing', async () => {
    mockFetch({
      'POST /api/auth/otp/request': () => ok,
      'POST /api/auth/otp/verify': () => ({ status: 400, body: { error: 'That code is not right or has expired' } }),
    });
    renderApp('/login');
    await userEvent.type(await screen.findByLabelText('Mobile number'), '9876543210');
    await userEvent.click(screen.getByRole('button', { name: 'Send code' }));
    await userEvent.type(await screen.findByLabelText('6-digit code'), '000000');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('That code is not right or has expired');
    expect(screen.getByLabelText('6-digit code')).toBeInTheDocument();
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
  });

  it('shows a number problem next to the phone box and does not move on', async () => {
    mockFetch({
      'POST /api/auth/otp/request': () => ({ status: 400, body: { error: 'Please fix the highlighted fields', fields: { phone: 'Enter a valid mobile number' } } }),
    });
    renderApp('/login');
    await userEvent.type(await screen.findByLabelText('Mobile number'), '123');
    await userEvent.click(screen.getByRole('button', { name: 'Send code' }));
    expect(await screen.findByText('Enter a valid mobile number')).toBeInTheDocument();
    expect(screen.getByLabelText('Mobile number')).toHaveAccessibleDescription('Enter a valid mobile number');
    expect(screen.queryByLabelText('6-digit code')).not.toBeInTheDocument();
  });

  it('shows the rate limit message with how long to wait, and holds the button until then', async () => {
    mockFetch({
      'POST /api/auth/otp/request': () => ({ status: 429, body: { error: 'Too many codes were sent to this number. Please wait a little before trying again.', retryAfterSeconds: 600 } }),
    });
    renderApp('/login');
    await userEvent.type(await screen.findByLabelText('Mobile number'), '8480856982');
    await userEvent.click(screen.getByRole('button', { name: 'Send code' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Too many codes were sent to this number');
    expect(screen.getByText(/try again in 10 minutes/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send code' })).toBeDisabled();
  });

  it('creates an account with a name, a phone number and a code', async () => {
    const fetchMock = mockFetch({
      'POST /api/auth/otp/request': () => ok,
      'POST /api/auth/otp/verify': () => ({ status: 201, body: { token: 'new', user: asha } }),
    });
    renderApp('/register');
    expect(await screen.findByRole('heading', { level: 1, name: 'Create your account' })).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Name'), 'Asha Rao');
    await userEvent.type(screen.getByLabelText('Mobile number'), '9876543210');
    await userEvent.click(screen.getByRole('button', { name: 'Send code' }));
    await userEvent.type(await screen.findByLabelText('6-digit code'), '482913');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Upcoming events' })).toBeInTheDocument();
    expect(JSON.parse(String(fetchMock.mock.calls[0]![1]!.body))).toEqual({ purpose: 'signup', phone: '9876543210', name: 'Asha Rao' });
    expect(JSON.parse(String(fetchMock.mock.calls[1]![1]!.body))).toEqual({ purpose: 'signup', phone: '9876543210', code: '482913' });
  });

  it('tells someone whose number already has an account to log in instead', async () => {
    mockFetch({ 'POST /api/auth/otp/request': () => ({ status: 409, body: { error: 'This number already has an account. Log in instead.' } }) });
    renderApp('/register');
    await userEvent.type(await screen.findByLabelText('Name'), 'Asha');
    await userEvent.type(screen.getByLabelText('Mobile number'), '9876543210');
    await userEvent.click(screen.getByRole('button', { name: 'Send code' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('already has an account');
    expect(screen.getByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login');
  });

  it('waits before offering another code, then sends a new one', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const fetchMock = mockFetch({ 'POST /api/auth/otp/request': () => ok });
      renderApp('/login');
      await userEvent.type(await screen.findByLabelText('Mobile number'), '9876543210');
      await userEvent.click(screen.getByRole('button', { name: 'Send code' }));
      const resend = await screen.findByRole('button', { name: /resend code in \d+s/i });
      expect(resend).toBeDisabled();
      act(() => void vi.advanceTimersByTime(31_000));
      const ready = await screen.findByRole('button', { name: 'Resend code' });
      expect(ready).toBeEnabled();
      await userEvent.click(ready);
      expect(fetchMock.mock.calls.filter(([u]) => String(u).includes('/otp/request'))).toHaveLength(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('lets someone go back and fix the number', async () => {
    mockFetch({ 'POST /api/auth/otp/request': () => ok });
    renderApp('/login');
    await userEvent.type(await screen.findByLabelText('Mobile number'), '9876543210');
    await userEvent.click(screen.getByRole('button', { name: 'Send code' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Use a different number' }));
    expect(screen.getByLabelText('Mobile number')).toHaveValue('9876543210');
    expect(screen.queryByLabelText('6-digit code')).not.toBeInTheDocument();
  });

  it('has a separate password login for staff, reached from the login page', async () => {
    const fetchMock = mockFetch({ 'POST /api/auth/login': () => ({ body: { token: 'adm', user: boss } }) });
    renderApp('/login');
    await userEvent.click(await screen.findByRole('link', { name: /staff/i }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Staff log in' })).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Email'), 'boss@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'long-admin-pass');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Upcoming events' })).toBeInTheDocument();
    expect(JSON.parse(String(fetchMock.mock.calls[0]![1]!.body))).toEqual({ email: 'boss@example.com', password: 'long-admin-pass' });
    expect(localStorage.getItem(TOKEN_KEY)).toBe('adm');
  });

  it('shows the server message on the staff page when the password is wrong', async () => {
    mockFetch({ 'POST /api/auth/login': () => ({ status: 401, body: { error: 'Email or password is incorrect' } }) });
    renderApp('/login/staff');
    await userEvent.type(await screen.findByLabelText('Email'), 'boss@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'wrong-password');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Email or password is incorrect');
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
  });

  it('keeps someone logged in across a reload using the stored token', async () => {
    mockFetch({ 'GET /api/auth/me': () => ({ body: { user: asha } }) });
    renderApp('/', asha);
    expect(await screen.findByRole('heading', { level: 1, name: 'Upcoming events' })).toBeInTheDocument();
  });

  it('drops an expired token and asks the person to log in again', async () => {
    mockFetch({ 'GET /api/auth/me': () => ({ status: 401, body: { error: 'Please log in' } }) });
    renderApp('/', asha);
    expect(await screen.findByRole('heading', { level: 1, name: 'Log in' })).toBeInTheDocument();
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
  });

  it('logs out from the menu', async () => {
    mockFetch({ 'GET /api/auth/me': () => ({ body: { user: asha } }) });
    renderApp('/', asha);
    await userEvent.click(await screen.findByRole('button', { name: 'Log out' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Log in' })).toBeInTheDocument();
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
  });
});

describe('navigation', () => {
  it('shows the Admin link only to admins', async () => {
    mockFetch({ 'GET /api/auth/me': () => ({ body: { user: boss } }) });
    const { unmount } = renderApp('/', boss);
    const nav = await screen.findByRole('navigation');
    expect(within(nav).getByRole('link', { name: 'Admin' })).toBeInTheDocument();
    unmount();

    mockFetch({ 'GET /api/auth/me': () => ({ body: { user: asha } }) });
    renderApp('/', asha);
    const userNav = await screen.findByRole('navigation');
    expect(within(userNav).queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument();
    expect(within(userNav).getByRole('link', { name: 'My bookings' })).toBeInTheDocument();
  });

  it('keeps ordinary users out of the admin page', async () => {
    mockFetch({ 'GET /api/auth/me': () => ({ body: { user: asha } }) });
    renderApp('/admin', asha);
    expect(await screen.findByRole('heading', { level: 1, name: 'Upcoming events' })).toBeInTheDocument();
  });

  it('shows a not-found page for a bad address, with a way home', async () => {
    mockFetch({});
    renderApp('/no/such/page');
    expect(await screen.findByRole('heading', { level: 1, name: 'Page not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /events/i })).toHaveAttribute('href', '/');
  });

  it.each(['/login', '/register', '/login/staff', '/no/such/page'])('has exactly one h1 on %s', async (route) => {
    mockFetch({});
    renderApp(route);
    await waitFor(() => expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1));
  });
});
