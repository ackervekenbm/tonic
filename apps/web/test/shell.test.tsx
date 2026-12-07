// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { I18nProvider } from '@lingui/react';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

type Session = { data: { user: { id: string; email: string } } | null; isPending: boolean; error: unknown };
// A tiny reactive stand-in for better-auth's session atom.
const auth = vi.hoisted(() => {
  let current: Session = { data: null, isPending: false, error: null };
  const listeners = new Set<() => void>();
  return {
    get: () => current,
    set(s: Session) {
      current = s;
      listeners.forEach((fn) => fn());
    },
    subscribe(fn: () => void) {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
    refetch: vi.fn(async () => {}),
  };
});
vi.mock('../src/lib/auth', async () => {
  const { useSyncExternalStore } = await import('react');
  const useSession = () => ({ ...useSyncExternalStore(auth.subscribe, auth.get), refetch: auth.refetch });
  return { useSession, forgetLastUser: vi.fn(), authClient: { useSession, signIn: { email: vi.fn() }, signOut: vi.fn() } };
});

// Lets a test make opening the device log fail; otherwise the real IndexedDB-backed log.
const openFails = vi.hoisted(() => ({ times: 0 }));
vi.mock('../src/sync/outbox', async (orig) => {
  const real = await orig<typeof import('../src/sync/outbox')>();
  return {
    ...real,
    openUserLog: (id: string) => (openFails.times-- > 0 ? Promise.reject(new Error('blocked')) : real.openUserLog(id)),
  };
});

import type { AttemptRecord } from '@tonic/shared';
import { i18n } from '../src/i18n';
import { createAppRouter } from '../src/router';
import { putSong } from '../src/songs/store';
import { openUserLog } from '../src/sync/outbox';

const signedIn = (id: string): Session => ({ data: { user: { id, email: `${id}@example.com` } }, isPending: false, error: null });
const signedOut: Session = { data: null, isPending: false, error: null };

function renderAt(path: string, fetchFn: (url: string, init?: RequestInit) => Promise<Response>) {
  vi.stubGlobal('scrollTo', vi.fn()); // jsdom lacks it; the router restores scroll
  const fetchMock = vi.fn(fetchFn);
  vi.stubGlobal('fetch', fetchMock);
  const router = createAppRouter();
  render(
    <I18nProvider i18n={i18n}>
      <RouterProvider router={router} history={createMemoryHistory({ initialEntries: [path] })} />
    </I18nProvider>,
  );
  return { router, fetchMock };
}
const emptyPage = async () => new Response('{"attempts":[],"next":null}');
const settle = () => act(() => new Promise((r) => setTimeout(r, 300)));

const attempt: AttemptRecord = {
  id: '0190a000-0000-7000-8000-000000000001',
  skillIds: ['degree-id-1-5'],
  templateId: 'degree-id',
  contentVersion: '0123456789ab',
  generatorVersion: 1,
  seed: 1,
  params: {},
  key: 'C',
  timbre: 'piano',
  answer: '5',
  correct: true,
  selfGrade: null,
  latencyMs: 800,
  clientTs: '2026-11-10T10:00:00.000Z',
};

describe('app shell', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    auth.refetch.mockReset();
  });

  it('redirects to /login without a session', async () => {
    auth.set(signedOut);
    const { router } = renderAt('/profile', emptyPage);
    expect(await screen.findByRole('button', { name: /sign in/i })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
  });

  it('shows the tabs and profile avatar when signed in', async () => {
    auth.set(signedIn('ana'));
    renderAt('/song-lab', emptyPage);
    expect(await screen.findByText(/The audio stays on this device/)).toBeInTheDocument();
    for (const name of [/^today$/i, /^learn$/i, /^song lab$/i]) expect(screen.getByRole('link', { name })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /^profile$/i })).toHaveAttribute('href', '/profile');
  });

  it('a 401 from sync clears the session and stays on /login', async () => {
    auth.set(signedIn('ana'));
    auth.refetch.mockImplementation(async () => auth.set(signedOut)); // the server says the session is gone
    const { router, fetchMock } = renderAt('/', async () => new Response('{"error":"unauthorized"}', { status: 401 }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
    await settle();
    const calls = fetchMock.mock.calls.length;
    await settle();
    expect(router.state.location.pathname).toBe('/login');
    expect(fetchMock.mock.calls.length).toBe(calls);
    expect(auth.refetch).toHaveBeenCalled();
  });

  it('a device log that fails to open shows an error with retry, not a blank screen', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    openFails.times = 1;
    auth.set(signedIn('ana'));
    renderAt('/song-lab', emptyPage);
    const retry = await screen.findByRole('button', { name: /try again/i });
    expect(screen.getByRole('alert')).toHaveTextContent(/couldn't open/i);
    expect(err).toHaveBeenCalled();
    act(() => retry.click());
    expect(await screen.findByText(/The audio stays on this device/)).toBeInTheDocument();
    err.mockRestore();
  });

  it('the practice player hides the shell chrome (no tabs, header or skip link behind it)', async () => {
    auth.set(signedIn('ana'));
    localStorage.setItem('tonic.seen.ana', '["home-1-vs-5"]'); // read the lesson, so practice opens
    renderAt('/practice/home-1-vs-5', emptyPage);
    expect(await screen.findByRole('button', { name: /tap to enable sound/i })).toBeInTheDocument();
    for (const name of [/^today$/i, /^song lab$/i, /^profile$/i, /skip to content/i, /tonic, today/i])
      expect(screen.queryByRole('link', { name })).toBeNull();
    expect(screen.getByRole('link', { name: /end practice/i })).toBeInTheDocument();
  });

  it("today's session is full-screen too, with or without a trailing slash", async () => {
    auth.set(signedIn('ana-session'));
    const practised = { ...attempt, id: '0190a000-0000-7000-8000-000000000003', skillIds: ['notes.naturals'], templateId: 'name-naturals' };
    const fetchFn = async (url: string) =>
      url.startsWith('/api/attempts?') ? new Response(JSON.stringify({ attempts: [practised], next: null })) : emptyPage();
    renderAt('/session/', fetchFn);
    // Naming keys is silent: no sound gate before it.
    expect(await screen.findByText('Which note has the dot?')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /tap to enable sound/i })).toBeNull();
    for (const name of [/^today$/i, /^song lab$/i, /^profile$/i, /skip to content/i, /tonic, today/i])
      expect(screen.queryByRole('link', { name })).toBeNull();
    expect(screen.getByRole('link', { name: /end practice/i })).toHaveAttribute('href', '/');
  });

  it('a test-out is full-screen: no shell behind it to tab into', async () => {
    auth.set(signedIn('ana-testout'));
    renderAt('/test-out/notes-keyboard', async () => emptyPage());
    expect(await screen.findByRole('heading', { name: 'Skip ahead: Notes & keyboard' })).toBeInTheDocument();
    for (const name of [/^today$/i, /^song lab$/i, /^profile$/i, /skip to content/i])
      expect(screen.queryByRole('link', { name })).toBeNull();
  });

  // A returning user on a new device: empty device log, attempts still on the server.
  function pendingPull(skillIds = ['degree.1.major'], templateId = 'deg-1-5-major') {
    let release!: () => void;
    const pulled = new Promise<void>((r) => (release = r));
    const practised = { ...attempt, id: '0190a000-0000-7000-8000-000000000002', skillIds, templateId };
    const fetchFn = async (url: string) => {
      if (!url.startsWith('/api/attempts?')) return emptyPage();
      await pulled;
      return new Response(JSON.stringify({ attempts: [practised], next: null }));
    };
    return { release, fetchFn };
  }

  it('Today waits for the first pull before offering a start button', async () => {
    const { release, fetchFn } = pendingPull(['notes.naturals'], 'name-naturals'); // the first lesson practised
    auth.set(signedIn('new-device-today'));
    renderAt('/', fetchFn);
    expect(await screen.findByRole('heading', { name: 'Ready when you are.' })).toBeInTheDocument();
    await settle();
    expect(screen.queryByRole('link', { name: /^(Start|Learn the)/ })).toBeNull();
    release();
    expect(await screen.findByRole('link', { name: 'Start practice' })).toHaveAttribute('href', '/session');
  });

  it('practice opened directly waits for the first pull, then starts without a warm-up', async () => {
    const { release, fetchFn } = pendingPull();
    auth.set(signedIn('new-device-practice'));
    const { router } = renderAt('/practice/home-1-vs-5', fetchFn);
    await settle();
    expect(router.state.location.pathname).toBe('/practice/home-1-vs-5');
    release();
    expect(await screen.findByText('1/20')).toBeInTheDocument();
    expect(screen.queryByText(/Warm-up/)).toBeNull();
    expect(router.state.location.pathname).toBe('/practice/home-1-vs-5');
  });

  it('offline, the header says so and counts the answers waiting to sync; back online it goes', async () => {
    const log = await openUserLog('off-1');
    await log.add(attempt);
    log.close();
    auth.set(signedIn('off-1'));
    let up = false;
    renderAt('/learn', async (url, init) => {
      if (!up) throw new TypeError('Failed to fetch');
      return init?.method === 'POST' ? new Response(JSON.stringify({ accepted: [attempt.id], rejected: [] })) : emptyPage();
    });
    const status = await screen.findByText('Offline');
    expect(status).toHaveAttribute('role', 'status'); // the count is outside the live region, so it changes quietly
    await waitFor(() => expect(status.parentElement).toHaveTextContent('Offline· 1 to sync'));
    // a song change made offline counts too, as soon as it is stored
    await putSong('off-1', { fingerprint: 'a'.repeat(64), title: 'Tune', addedAt: 1, durationSec: 3, peaks: new Float32Array(2) }, new Blob([]));
    await waitFor(() => expect(status.parentElement).toHaveTextContent('Offline· 2 to sync'));
    expect(status).toHaveTextContent(/^Offline$/);
    up = true;
    await act(async () => void window.dispatchEvent(new Event('online')));
    await waitFor(() => expect(screen.queryByText(/Offline/)).toBeNull());
  });

  it("the next user on the device never uploads or sees the previous user's attempts", async () => {
    const a = await openUserLog('user-a');
    await a.add(attempt); // recorded by A, not yet synced
    a.close();
    auth.set(signedIn('user-a'));
    const posts: string[] = [];
    const { router } = renderAt('/', async (url, init) => {
      if (init?.method === 'POST') {
        posts.push(String(init.body));
        return new Response('', { status: 503 }); // A's upload fails, so the attempt stays queued
      }
      return emptyPage();
    });
    await waitFor(() => expect(posts).toHaveLength(1));
    act(() => auth.set(signedOut)); // sign out
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
    posts.length = 0;
    act(() => auth.set(signedIn('user-b')));
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
    await settle();
    expect(posts).toEqual([]);
    const b = await openUserLog('user-b');
    expect(await b.all()).toEqual([]);
    b.close();
  });
});
