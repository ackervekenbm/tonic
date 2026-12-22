// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const signInEmail = vi.hoisted(() => vi.fn());
const signInPasskey = vi.hoisted(() => vi.fn());
vi.mock('../src/lib/auth', async (orig) => ({
  ...(await orig<object>()),
  authClient: { signIn: { email: signInEmail, passkey: signInPasskey } },
}));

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

  it('a server that is down is not a wrong password', async () => {
    signInEmail.mockResolvedValue({ data: null, error: { status: 502, message: '' } });
    renderLogin();
    await userEvent.type(screen.getByLabelText(/email/i), 'ana@example.com');
    await userEvent.type(screen.getByLabelText(/password/i), 'correct horse battery');
    await userEvent.click(screen.getByRole('button', { name: /sign in/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/^Can't reach Tonic right now/);
  });
});

describe('passkey sign-in', () => {
  beforeEach(() => {
    signInPasskey.mockReset();
    vi.stubGlobal('PublicKeyCredential', function PublicKeyCredential() {});
  });
  afterEach(() => vi.unstubAllGlobals());
  const button = () => screen.getByRole('button', { name: 'Sign in with a passkey' });

  it('is hidden when the browser has no passkey support', () => {
    vi.unstubAllGlobals();
    renderLogin();
    expect(screen.queryByRole('button', { name: /passkey/i })).toBeNull();
  });

  it('signs in with the passkey and goes home', async () => {
    signInPasskey.mockResolvedValue({ data: { session: {} }, error: null });
    const onSignedIn = renderLogin();
    await userEvent.click(button());
    expect(signInPasskey).toHaveBeenCalled();
    expect(onSignedIn).toHaveBeenCalled();
  });

  it('points to the password when the passkey fails', async () => {
    signInPasskey.mockResolvedValue({ data: null, error: { status: 400, code: 'PASSKEY_NOT_FOUND', message: 'Passkey not found' } });
    const onSignedIn = renderLogin();
    await userEvent.click(button());
    expect(await screen.findByRole('alert')).toHaveTextContent("That passkey didn't work. Use your password instead.");
    expect(onSignedIn).not.toHaveBeenCalled();
  });

  it.each([
    [502, /^Can't reach Tonic right now/],
    [429, /^Too many attempts/],
  ])('a %i is not the passkey\'s fault', async (status, text) => {
    signInPasskey.mockResolvedValue({ data: null, error: { status, message: '' } });
    renderLogin();
    await userEvent.click(button());
    expect(await screen.findByRole('alert')).toHaveTextContent(text);
  });

  it('treats AUTH_CANCELLED (a failed verify request) as a failure, not a cancel', async () => {
    signInPasskey.mockResolvedValue({ data: null, error: { status: 400, code: 'AUTH_CANCELLED', message: 'auth cancelled' } });
    renderLogin();
    await userEvent.click(button());
    expect(await screen.findByRole('alert')).toHaveTextContent("That passkey didn't work. Use your password instead.");
  });

  it('says nothing when the browser prompt is cancelled', async () => {
    signInPasskey.mockResolvedValue({ data: null, error: { status: 400, code: 'ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY', message: 'The operation either timed out or was not allowed.' } });
    const onSignedIn = renderLogin();
    await userEvent.click(button());
    await waitFor(() => expect(signInPasskey).toHaveBeenCalled());
    expect(screen.getByRole('alert')).toBeEmptyDOMElement();
    expect(onSignedIn).not.toHaveBeenCalled();
  });
});
