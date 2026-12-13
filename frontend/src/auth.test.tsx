import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { asha, boss, mockFetch, renderApp, TOKEN_KEY } from './test/utils';

describe('signing in and out', () => {
  it('sends a logged-out visitor to the login page', async () => {
    mockFetch({});
    renderApp('/');
    expect(await screen.findByRole('heading', { level: 1, name: 'Log in' })).toBeInTheDocument();
  });

  it('logs in, remembers the token and lands on the events page', async () => {
    const fetchMock = mockFetch({ 'POST /api/auth/login': () => ({ body: { token: 'abc', user: asha } }) });
    renderApp('/login');
    await userEvent.type(await screen.findByLabelText('Email'), 'asha@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'correct-horse-9');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Upcoming events' })).toBeInTheDocument();
    expect(localStorage.getItem(TOKEN_KEY)).toBe('abc');
    expect(JSON.parse(String(fetchMock.mock.calls[0]![1]!.body))).toEqual({ email: 'asha@example.com', password: 'correct-horse-9' });
  });

  it('shows the server message when the password is wrong and stores nothing', async () => {
    mockFetch({ 'POST /api/auth/login': () => ({ status: 401, body: { error: 'Email or password is incorrect' } }) });
    renderApp('/login');
    await userEvent.type(await screen.findByLabelText('Email'), 'asha@example.com');
    await userEvent.type(screen.getByLabelText('Password'), 'wrong-password');
    await userEvent.click(screen.getByRole('button', { name: 'Log in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Email or password is incorrect');
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
  });

  it('registers a new account and shows field errors next to the inputs', async () => {
    mockFetch({
      'POST /api/auth/register': (body) =>
        body.email === 'bad'
          ? { status: 400, body: { error: 'Please fix the highlighted fields', fields: { email: 'Enter a valid email' } } }
          : { status: 201, body: { token: 'new', user: asha } },
    });
    renderApp('/register');
    expect(await screen.findByRole('heading', { level: 1, name: 'Create your account' })).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Name'), 'Asha Rao');
    await userEvent.type(screen.getByLabelText('Email'), 'bad');
    await userEvent.type(screen.getByLabelText('Password'), 'correct-horse-9');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByText('Enter a valid email')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveAccessibleDescription('Enter a valid email');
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

  it.each(['/login', '/register', '/no/such/page'])('has exactly one h1 on %s', async (route) => {
    mockFetch({});
    renderApp(route);
    await waitFor(() => expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1));
  });
});
