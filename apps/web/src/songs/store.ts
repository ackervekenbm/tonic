// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import type { Degree, KeyAnalysis } from '@tonic/engine';
import type { SongMeta as SyncedSong } from '@tonic/shared';
import { openDB } from 'idb';

/** Song audio stays in this per-user database on the device: it is never uploaded, synced or cached by the service worker. */
export interface SongMeta {
  fingerprint: string;
  title: string;
  addedAt: number;
  durationSec: number;
  /** Min/max pairs for the waveform, see `peaks()`. */
  peaks: Float32Array;
  /** Beat times (seconds) and tempo from the analysis worker, once found; `beats: []` when the song has no clear beat. */
  beats?: number[];
  bpm?: number;
  /** The analyser's opinion (top 3 and the timeline), once found. Stays on the device. */
  key?: KeyAnalysis;
  /** A key the learner checked against a trusted source, `A:minor`; null once cleared. */
  verifiedKey?: string | null;
  /** The phrase the learner wrote down in Find notes, as degrees. Stays on the device (never synced). */
  notes?: Degree[];
  /** When the learner last renamed it or set its key (ISO); synced with `title` and `verifiedKey`, the newest change wins. */
  updatedAt: string;
  /** The `updatedAt` the server has; older means a change still to push. */
  syncedAt?: string;
}
type Row = SongMeta & { file: Blob };
/** A song this user has on another device only: what the server keeps of it. */
export type RemoteSong = SyncedSong;
const STORE = 'songs';
const REMOTE = 'remote';
export const TITLE_MAX = 100;
/** A newly opened file hasn't been changed by the learner yet, so any title or key from another device wins over it. */
export const NEVER = new Date(0).toISOString();

async function withDb<T>(userId: string, fn: (db: Awaited<ReturnType<typeof openDB>>) => Promise<T>): Promise<T> {
  const db = await openDB(`tonic-songs-${userId}`, 2, {
    upgrade: (d, old) => {
      if (old < 1) d.createObjectStore(STORE, { keyPath: 'fingerprint' });
      if (old < 2) d.createObjectStore(REMOTE, { keyPath: 'fingerprint' });
    },
  });
  try {
    return await fn(db);
  } finally {
    db.close();
  }
}
/** Fired on window after each write to a song, e.g. so the shell can recount what waits to sync. */
export const SONGS_CHANGED = 'tonic:songs-changed';
const changed = <T>(p: Promise<T>) => p.then((r) => (window.dispatchEvent(new Event(SONGS_CHANGED)), r));
// Songs stored before sync have no `updatedAt`: never changed, so never newer than another device.
const fill = (r: Row): Row => ({ ...r, updatedAt: r.updatedAt ?? NEVER });
const meta = (r: Row): SongMeta => {
  const { file, ...m } = fill(r);
  return (void file, m);
};
// A change is always later than the version it replaces, also when this device's clock runs behind the one that made it.
const stampAfter = (r: Row) => new Date(Math.max(Date.now(), Date.parse(fill(r).updatedAt) + 1)).toISOString();
const later = (a: string, b: string) => Date.parse(a) > Date.parse(b);
export const isDirty = (s: SongMeta) => !s.syncedAt || later(s.updatedAt, s.syncedAt);

export const listSongs = (userId: string) =>
  withDb(userId, async (db) => ((await db.getAll(STORE)) as Row[]).map(meta).sort((a, b) => b.addedAt - a.addedAt));

export const getSong = (userId: string, fp: string) =>
  withDb(userId, async (db) => {
    const row = (await db.get(STORE, fp)) as Row | undefined;
    return row ? fill(row) : null;
  });

/** A fingerprint already here keeps its record (title included), which is returned. One known from another device takes its title and key. */
export const putSong = (userId: string, m: Omit<SongMeta, 'updatedAt' | 'syncedAt'>, file: Blob) =>
  changed(withDb(userId, async (db) => {
    const tx = db.transaction([STORE, REMOTE], 'readwrite');
    const songs = tx.objectStore(STORE);
    const existing = (await songs.get(m.fingerprint)) as Row | undefined;
    let row: Row | undefined;
    if (!existing) {
      const r = (await tx.objectStore(REMOTE).get(m.fingerprint)) as RemoteSong | undefined;
      row = r ? { ...m, title: r.title, verifiedKey: r.verifiedKey, updatedAt: r.updatedAt, syncedAt: r.updatedAt, file } : { ...m, updatedAt: NEVER, file };
      await songs.put(row);
      await tx.objectStore(REMOTE).delete(m.fingerprint);
    }
    await tx.done;
    return meta(existing ?? row!);
  }));

export const renameSong = (userId: string, fp: string, title: string) =>
  changed(withDb(userId, async (db) => {
    const tx = db.transaction(STORE, 'readwrite');
    const row = (await tx.store.get(fp)) as Row | undefined;
    if (row) await tx.store.put({ ...row, title: title.trim().slice(0, TITLE_MAX), updatedAt: stampAfter(row) });
    await tx.done;
  }));

/** Merges analysis results, written notes or a verified key into a stored song; a song deleted meanwhile stays deleted. */
export const updateSong = (userId: string, fp: string, patch: Partial<Pick<SongMeta, 'beats' | 'bpm' | 'key' | 'verifiedKey' | 'notes'>>) =>
  changed(withDb(userId, async (db) => {
    const tx = db.transaction(STORE, 'readwrite');
    const row = (await tx.store.get(fp)) as Row | undefined;
    if (row) await tx.store.put({ ...row, ...patch, ...('verifiedKey' in patch && { updatedAt: stampAfter(row) }) });
    await tx.done;
  }));

export const deleteSong = (userId: string, fp: string) => changed(withDb(userId, (db) => db.delete(STORE, fp)));

/** Takes the server's copy of a song when it is newer (title and key together); `sentAt` is a change the server just took. */
export const mergeRemote = (userId: string, s: RemoteSong, sentAt?: string) =>
  changed(withDb(userId, async (db) => {
    const tx = db.transaction(STORE, 'readwrite');
    const raw = (await tx.store.get(s.fingerprint)) as Row | undefined;
    if (raw) {
      const row = fill(raw);
      const synced = [row.syncedAt, sentAt, s.updatedAt].filter((x): x is string => !!x).reduce((a, b) => (later(b, a) ? b : a));
      // Never past our own change: a server stamp it clamped below ours still counts as taken via `sentAt`.
      const upTo = later(synced, row.updatedAt) ? row.updatedAt : synced;
      // Our own change, taken as sent (perhaps with a clamped stamp): keep the server's stamp so devices agree.
      const ours = sentAt === row.updatedAt && s.title === row.title && s.verifiedKey === (row.verifiedKey ?? null);
      await tx.store.put(
        ours || later(s.updatedAt, row.updatedAt)
          ? { ...row, title: s.title, verifiedKey: s.verifiedKey, updatedAt: s.updatedAt, syncedAt: s.updatedAt }
          : { ...row, syncedAt: upTo },
      );
    }
    await tx.done;
    return !!raw;
  }));

/** Songs on the server without a file here, sorted by title. */
export const listRemote = (userId: string) =>
  withDb(userId, async (db) => {
    const here = new Set((await db.getAllKeys(STORE)) as string[]);
    return ((await db.getAll(REMOTE)) as RemoteSong[]).filter((r) => !here.has(r.fingerprint)).sort((a, b) => a.title.localeCompare(b.title));
  });

export const setRemote = (userId: string, rows: RemoteSong[]) =>
  withDb(userId, async (db) => {
    const tx = db.transaction(REMOTE, 'readwrite');
    await tx.store.clear();
    for (const r of rows) await tx.store.put(r);
    await tx.done;
  });

export const forgetRemote = (userId: string, fp: string) => withDb(userId, (db) => db.delete(REMOTE, fp));
