// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { SongListResponse, SongMeta } from '@tonic/shared';
import { deleteSongRemote, getSongsRemote, putSongRemote } from '../lib/api';
import { forgetRemote, getSong, isDirty, listSongs, mergeRemote, setRemote } from '../songs/store';
import type { FlushStatus } from './outbox';

/** The shell signs out on this, as it does when attempt sync gets a 401. */
export const UNAUTHORIZED = 'tonic:unauthorized';

/** `failed`: the server answered with an error for this request only; sync goes on with the rest. */
export type SongSyncStatus = FlushStatus | 'failed';

async function call(req: () => Promise<Response>): Promise<Response | SongSyncStatus> {
  let res: Response;
  try {
    res = await req();
  } catch {
    return 'offline';
  }
  if (res.status === 401) {
    window.dispatchEvent(new Event(UNAUTHORIZED));
    return 'unauthorized';
  }
  return res.ok ? res : 'failed'; // a 4xx/5xx stays dirty and is retried on the next Song lab open
}

/** Sends a song's title and verified key if they changed since the server last had them. */
export async function pushSong(userId: string, fp: string, f: typeof fetch = fetch): Promise<SongSyncStatus> {
  const song = await getSong(userId, fp);
  if (!song || !isDirty(song)) return 'ok';
  const sent = song.updatedAt;
  const res = await call(() => putSongRemote(f, fp, { title: song.title, verifiedKey: song.verifiedKey ?? null, updatedAt: sent }));
  if (typeof res === 'string') return res;
  await mergeRemote(userId, SongMeta.parse(await res.json()), sent);
  return 'ok';
}

/** On Song lab open: push what changed here, then take newer changes from other devices and list songs that are only there. */
export async function syncSongs(userId: string, f: typeof fetch = fetch): Promise<SongSyncStatus> {
  for (const s of await listSongs(userId)) {
    const status = await pushSong(userId, s.fingerprint, f);
    if (status === 'offline' || status === 'unauthorized') return status; // one rejected song doesn't hold up the rest
  }
  const res = await call(() => getSongsRemote(f));
  if (typeof res === 'string') return res;
  const { songs } = SongListResponse.parse(await res.json());
  const elsewhere = [];
  for (const s of songs) if (!(await mergeRemote(userId, s))) elsewhere.push(s);
  await setRemote(userId, elsewhere);
  return 'ok';
}

/** Removes a song's title and key from the server (devices with the file keep theirs); throws when the server can't be reached. */
export async function removeFromAccount(userId: string, fp: string, f: typeof fetch = fetch): Promise<void> {
  const res = await call(() => deleteSongRemote(f, fp));
  if (typeof res === 'string') throw new Error(`remove from account: ${res}`);
  await forgetRemote(userId, fp);
}
