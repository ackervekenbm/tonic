import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const signInEmail = vi.hoisted(() => vi.fn());
vi.mock('../src/lib/auth', () => ({ authClient: { signIn: { email: signInEmail } } }));

import { I18nProvider } from '@lingui/react';
import { i18n } from '../src/i18n';
import { LoginForm } from '../src/routes/login';

const renderLogin = (onSignedIn = vi.fn()) => {
  render(
    <I18nProvider i18n={i18n}>
      <LoginForm onSignedIn={onSignedIn} />
    </I18nProvider>,
  );
  return onSignedIn;
};

describe('login', () => {
  beforeEach(() => signInEmail.mockReset());

  it('renders an email and password form without a sign-up link', () => {
    renderLogin();
    expect(screen.getByLabelText(/email/i)).toHaveAttribute('type', 'email');
    expect(screen.getByLabelText(/password/i)).toHaveAttribute('type', 'password');
    expect(screen.queryByText(/sign up|create account|register/i)).toBeNull();
    expect(screen.queryAllByRole('link')).toHaveLength(0);
  });

  it('submits the values to authClient.signIn.email', async () => {
    signInEmail.mockResolvedValue({ data: { user: {} }, error: null });
    const onSignedIn = renderLogin();
    await userEvent.type(screen.getByLabelText(/email/i), 'ana@example.com');
    await userEvent.type(screen.getByLabelText(/password/i), 'correct horse battery');
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }));
    expect(signInEmail).toHaveBeenCalledWith({ email: 'ana@example.com', password: 'correct horse battery' });
    expect(onSignedIn).toHaveBeenCalled();
  });

  it('shows an error when sign-in fails', async () => {
    signInEmail.mockResolvedValue({ data: null, error: { status: 401, message: 'Invalid email or password' } });
    const onSignedIn = renderLogin();
    await userEvent.type(screen.getByLabelText(/email/i), 'ana@example.com');
    await userEvent.type(screen.getByLabelText(/password/i), 'wrong password!');
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/incorrect/i);
    expect(onSignedIn).not.toHaveBeenCalled();
  });
});
