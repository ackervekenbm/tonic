// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import type { AttemptRecord, SongPut } from '@tonic/shared';

// The API answers 401 when the session is not this user's, so a tab never syncs one user's data as another's.
const as = (userId: string) => ({ 'x-tonic-user': userId });

// Same origin in production (the API serves the SPA) and via the Vite proxy in dev; cookies go along.
export const postAttempts = (f: typeof fetch, userId: string) => (attempts: AttemptRecord[]) =>
  f('/api/attempts/batch', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json', ...as(userId) },
    body: JSON.stringify({ attempts }),
  });

export const PULL_LIMIT = 500;
export const getAttempts = (f: typeof fetch, userId: string, cursor: string | null) =>
  f(`/api/attempts?limit=${PULL_LIMIT}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`, { credentials: 'same-origin', headers: as(userId) });

/** Only these three fields, and the fingerprint in the path, ever leave the device for a song. */
export const putSongRemote = (f: typeof fetch, userId: string, fp: string, { title, verifiedKey, updatedAt }: SongPut) =>
  f(`/api/songs/${fp}`, {
    method: 'PUT',
    credentials: 'same-origin',
    headers: { 'content-type': 'application/json', ...as(userId) },
    body: JSON.stringify({ title, verifiedKey, updatedAt } satisfies SongPut),
  });
export const getSongsRemote = (f: typeof fetch, userId: string) => f('/api/songs', { credentials: 'same-origin', headers: as(userId) });
export const deleteSongRemote = (f: typeof fetch, userId: string, fp: string) =>
  f(`/api/songs/${fp}`, { method: 'DELETE', credentials: 'same-origin', headers: as(userId) });
