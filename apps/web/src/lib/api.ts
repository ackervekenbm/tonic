import type { AttemptRecord } from '@tonic/shared';

// Same origin in production (the API serves the SPA) and via the Vite proxy in dev; cookies go along.
export const postAttempts = (f: typeof fetch) => (attempts: AttemptRecord[]) =>
  f('/api/attempts/batch', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ attempts }),
  });

export const getAttempts = (f: typeof fetch, after: string | null) =>
  f(`/api/attempts?limit=500${after ? `&after=${after}` : ''}`, { credentials: 'same-origin' });
