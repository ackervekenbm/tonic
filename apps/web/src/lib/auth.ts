// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { passkeyClient } from '@better-auth/passkey/client';
import { createAuthClient } from 'better-auth/react';
import { useEffect } from 'react';

// No baseURL: same origin (the API serves the SPA; Vite proxies /api in dev).
export const authClient = createAuthClient({ plugins: [passkeyClient()] });

const LAST_USER = 'tonic.lastUser';
type LastUser = { id: string; email: string; name: string };
type SessionState = { data: { user: LastUser } | null; error: unknown; isPending: boolean };

const storedUser = (): LastUser | null => {
  const u: unknown = JSON.parse(localStorage.getItem(LAST_USER) ?? 'null');
  const ok = typeof u === 'object' && u !== null && typeof (u as LastUser).id === 'string' && typeof (u as LastUser).email === 'string';
  return ok ? (u as LastUser) : null;
};

/**
 * Offline, the session check fails, but the device still knows who was signed in: keep using the
 * last user (id, email, name only, never a token). A 401 or a signed-out answer is final.
 */
export function withOfflineUser<S extends SessionState>(s: S): S {
  try {
    if (s.data) {
      const { id, email, name } = s.data.user;
      const value = JSON.stringify({ id, email, name } satisfies LastUser);
      if (localStorage.getItem(LAST_USER) !== value) localStorage.setItem(LAST_USER, value);
    } else if (!s.isPending && !s.error) localStorage.removeItem(LAST_USER);
    else if (s.error && (s.error as { status?: number }).status !== 401) {
      const user = storedUser();
      // No `session` in the fallback: nothing in the app reads it.
      if (user) return { ...s, data: { user } as S['data'], error: null };
    }
  } catch {
    /* blocked storage or a corrupt value: no fallback */
  }
  return s;
}

/** Every sign-out calls this first, so an offline (failed) sign-out can't fall back to this user. */
export function forgetLastUser(): void {
  try {
    localStorage.removeItem(LAST_USER);
  } catch {
    /* blocked storage: nothing stored */
  }
}

const PENDING = 'tonic.signOutPending';
const signOutPending = () => {
  try {
    return localStorage.getItem(PENDING) === '1';
  } catch {
    return false;
  }
};
const setPending = (on: boolean) => {
  try {
    if (on) localStorage.setItem(PENDING, '1');
    else localStorage.removeItem(PENDING);
  } catch {
    /* blocked storage: the device-local sign-out still holds */
  }
};

/** A fresh sign-in supersedes a sign-out still owed to the server. */
export const clearSignOutPending = () => setPending(false);

let retrying: Promise<void> | null = null; // one attempt at a time, however many components are mounted

/** Resolves once no retried sign-out is in flight: its response clears the session cookie, so a sign-in must wait for it. */
export const signOutSettled = () => retrying ?? Promise.resolve();

/** The cookie is still valid on the server: finish the sign-out before trusting any session. Never loops. */
function retrySignOut(refetch: () => unknown) {
  if (retrying || !signOutPending() || !navigator.onLine) return;
  retrying = authClient
    .signOut()
    .then(
      (r) => {
        if ((r as { error?: unknown } | undefined)?.error) return;
        setPending(false);
        void refetch();
      },
      () => {},
    )
    .finally(() => (retrying = null));
}

/** Sign out here and on the server. If the server can't be reached, remember it and retry on the next online mount or `online` event. */
export async function signOut(): Promise<void> {
  forgetLastUser();
  const failed = await authClient.signOut().then(
    (r) => !!(r as { error?: unknown } | undefined)?.error,
    () => true,
  );
  if (failed) setPending(true);
}

export const useSession = () => {
  const s = authClient.useSession();
  const pending = signOutPending();
  const { refetch } = s;
  useEffect(() => {
    const go = () => retrySignOut(refetch);
    go();
    window.addEventListener('online', go);
    return () => window.removeEventListener('online', go);
  }, []);
  // Never fall back to `tonic.lastUser` (or a cached session) while a sign-out is owed.
  return pending ? ({ ...s, data: null, error: null, isPending: false } as typeof s) : withOfflineUser(s);
};

/** The person closed or dismissed the browser's passkey prompt (WebAuthn NotAllowedError / abort). */
export const passkeyCancelled = ({ code }: { code?: string; status: number }) =>
  code === 'ERROR_CEREMONY_ABORTED' || code === 'ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY';
