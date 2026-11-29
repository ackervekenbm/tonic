// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import type { AttemptRecord, SongPut } from '@tonic/shared';

// Same origin in production (the API serves the SPA) and via the Vite proxy in dev; cookies go along.
export const postAttempts = (f: typeof fetch) => (attempts: AttemptRecord[]) =>
  f('/api/attempts/batch', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ attempts }),
  });

export const PULL_LIMIT = 500;
export const getAttempts = (f: typeof fetch, cursor: string | null) =>
  f(`/api/attempts?limit=${PULL_LIMIT}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`, { credentials: 'same-origin' });

/** Only these three fields, and the fingerprint in the path, ever leave the device for a song. */
export const putSongRemote = (f: typeof fetch, fp: string, { title, verifiedKey, updatedAt }: SongPut) =>
  f(`/api/songs/${fp}`, {
    method: 'PUT',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ title, verifiedKey, updatedAt } satisfies SongPut),
  });
export const getSongsRemote = (f: typeof fetch) => f('/api/songs', { credentials: 'same-origin' });
export const deleteSongRemote = (f: typeof fetch, fp: string) => f(`/api/songs/${fp}`, { method: 'DELETE', credentials: 'same-origin' });
