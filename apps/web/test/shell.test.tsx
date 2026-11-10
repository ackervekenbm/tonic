import { I18nProvider } from '@lingui/react';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const session = vi.hoisted(() => ({ current: { data: null as unknown, isPending: false, error: null } }));
vi.mock('../src/lib/auth', () => {
  const useSession = () => session.current;
  return { useSession, authClient: { useSession, signIn: { email: vi.fn() }, signOut: vi.fn() } };
});

import { i18n } from '../src/i18n';
import { createAppRouter } from '../src/router';
import { openAttemptLog } from '../src/sync/outbox';

async function renderAt(path: string) {
  // Sync calls go nowhere in this test.
  vi.stubGlobal('scrollTo', vi.fn()); // jsdom lacks it; the router restores scroll
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{"attempts":[],"next":null}')));
  const router = createAppRouter({ log: await openAttemptLog(`shell-${path}`) });
  render(
    <I18nProvider i18n={i18n}>
      <RouterProvider router={router} history={createMemoryHistory({ initialEntries: [path] })} />
    </I18nProvider>,
  );
  return router;
}

describe('app shell', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('redirects to /login without a session', async () => {
    session.current = { data: null, isPending: false, error: null };
    const router = await renderAt('/profile');
    expect(await screen.findByRole('button', { name: /sign in/i })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
  });

  it('shows the tabs and profile avatar when signed in', async () => {
    session.current = { data: { user: { email: 'ana@example.com' } }, isPending: false, error: null };
    await renderAt('/song-lab');
    expect(await screen.findByText(/coming in a later update/i)).toBeInTheDocument();
    for (const name of [/^today$/i, /^learn$/i, /^song lab$/i]) expect(screen.getByRole('link', { name })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^profile$/i })).toHaveAttribute('href', '/profile');
  });
});
