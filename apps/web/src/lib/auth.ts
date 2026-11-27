import { passkeyClient } from '@better-auth/passkey/client';
import { createAuthClient } from 'better-auth/react';

// No baseURL: same origin (the API serves the SPA; Vite proxies /api in dev).
export const authClient = createAuthClient({ plugins: [passkeyClient()] });

const LAST_USER = 'tonic.lastUser';
type LastUser = { id: string; email: string; name: string };
type SessionState = { data: { user: LastUser } | null; error: unknown; isPending: boolean };

/**
 * Offline, the session check fails, but the device still knows who was signed in: keep using the
 * last user (id, email, name only, never a token). A 401 or a signed-out answer is final.
 */
export function withOfflineUser<S extends SessionState>(s: S): S {
  try {
    if (s.data) {
      const { id, email, name } = s.data.user;
      localStorage.setItem(LAST_USER, JSON.stringify({ id, email, name } satisfies LastUser));
    } else if (!s.isPending && !s.error) localStorage.removeItem(LAST_USER);
    else if (s.error && (s.error as { status?: number }).status !== 401) {
      const stored = localStorage.getItem(LAST_USER);
      // No `session` in the fallback: nothing in the app reads it.
      if (stored) return { ...s, data: { user: JSON.parse(stored) as LastUser } as S['data'], error: null };
    }
  } catch {
    /* blocked storage: no fallback */
  }
  return s;
}

export const useSession = () => withOfflineUser(authClient.useSession());

/** The person closed or dismissed the browser's passkey prompt (WebAuthn NotAllowedError / abort). */
export const passkeyCancelled = ({ code }: { code?: string; status: number }) =>
  code === 'ERROR_CEREMONY_ABORTED' || code === 'ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY';
