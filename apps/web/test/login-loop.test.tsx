// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

vi.mock('better-auth/react', () => ({
  createAuthClient: () => ({
    signOut: vi.fn(),
    signIn: {},
    useSession: () => ({ data: { user: { id: 'u1', email: 'a@b.c', name: 'A' } }, error: null, isPending: false, refetch: vi.fn() }),
  }),
}));
vi.mock('@tanstack/react-router', async (orig) => ({
  ...(await orig<object>()),
  Navigate: ({ to }: { to: string }) => <p>navigate {to}</p>,
  useNavigate: () => vi.fn(),
}));

import { I18nProvider } from '@lingui/react';
import { i18n } from '../src/i18n';
import { LoginPage } from '../src/routes/login';

afterEach(() => localStorage.clear());

const show = () =>
  render(
    <I18nProvider i18n={i18n}>
      <LoginPage />
    </I18nProvider>,
  );

it('shows the form, not a redirect home, while a sign-out is owed', () => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  localStorage.setItem('tonic.signOutPending', '1');
  show();
  expect(screen.queryByText('navigate /')).toBeNull();
  expect(screen.getByLabelText(/email/i)).toBeInTheDocument();
});

it('still redirects a signed-in user home', () => {
  show();
  expect(screen.getByText('navigate /')).toBeInTheDocument();
});
