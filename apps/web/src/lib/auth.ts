import { passkeyClient } from '@better-auth/passkey/client';
import { createAuthClient } from 'better-auth/react';

// No baseURL: same origin (the API serves the SPA; Vite proxies /api in dev).
export const authClient = createAuthClient({ plugins: [passkeyClient()] });
export const { useSession } = authClient;

/** The person closed or dismissed the browser's passkey prompt (WebAuthn NotAllowedError / abort). */
export const passkeyCancelled = ({ code }: { code?: string; status: number }) =>
  code === 'AUTH_CANCELLED' || code === 'ERROR_CEREMONY_ABORTED' || code === 'ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY';
