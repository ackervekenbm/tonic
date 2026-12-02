// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { I18nProvider } from '@lingui/react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const resetPassword = vi.hoisted(() => vi.fn());
vi.mock('../src/lib/auth', async (orig) => ({ ...(await orig<object>()), authClient: { resetPassword } }));

import { i18n } from '../src/i18n';
import { SetPasswordForm } from '../src/routes/setpassword';

const show = (token: string) =>
  render(
    <I18nProvider i18n={i18n}>
      <SetPasswordForm token={token} />
    </I18nProvider>,
  );
const submit = async (password: string) => {
  await userEvent.type(screen.getByLabelText('New password'), password);
  await userEvent.click(screen.getByRole('button', { name: 'Set password' }));
};

describe('set password', () => {
  beforeEach(() => resetPassword.mockReset());

  it('sets the password with the link token, then offers Sign in', async () => {
    resetPassword.mockResolvedValue({ data: { status: true }, error: null });
    show('tok');
    expect(screen.getByLabelText('New password')).toHaveAttribute('autocomplete', 'new-password');
    expect(screen.getByLabelText('New password')).toHaveAttribute('minlength', '12');
    await submit('my own password');
    expect(resetPassword).toHaveBeenCalledWith({ token: 'tok', newPassword: 'my own password' });
    expect(await screen.findByText('Your password is set.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
  });

  it('says when the link was used or has expired', async () => {
    resetPassword.mockResolvedValue({ data: null, error: { status: 400, code: 'INVALID_TOKEN' } });
    show('old');
    await submit('my own password');
    expect(await screen.findByRole('alert')).toHaveTextContent('This link has expired or was already used. Ask for a new one.');
  });

  it('without a token, says so instead of showing the form', () => {
    show('');
    expect(screen.getByText('This link has expired or was already used. Ask for a new one.')).toBeInTheDocument();
    expect(screen.queryByLabelText('New password')).toBeNull();
  });
});
