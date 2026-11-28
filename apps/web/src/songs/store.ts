import type { KeyAnalysis } from '@tonic/engine';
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
}
type Row = SongMeta & { file: Blob };
const STORE = 'songs';
export const TITLE_MAX = 100;

async function withDb<T>(userId: string, fn: (db: Awaited<ReturnType<typeof openDB>>) => Promise<T>): Promise<T> {
  const db = await openDB(`tonic-songs-${userId}`, 1, {
    upgrade: (d) => void d.createObjectStore(STORE, { keyPath: 'fingerprint' }),
  });
  try {
    return await fn(db);
  } finally {
    db.close();
  }
}
const meta = ({ file, ...m }: Row): SongMeta => (void file, m);

export const listSongs = (userId: string) =>
  withDb(userId, async (db) => ((await db.getAll(STORE)) as Row[]).map(meta).sort((a, b) => b.addedAt - a.addedAt));

export const getSong = (userId: string, fp: string) =>
  withDb(userId, async (db) => ((await db.get(STORE, fp)) as Row | undefined) ?? null);

export const getSongFile = async (userId: string, fp: string) => (await getSong(userId, fp))?.file ?? null;

/** A fingerprint already here keeps its record (title included), which is returned. */
export const putSong = (userId: string, m: SongMeta, file: Blob) =>
  withDb(userId, async (db) => {
    const tx = db.transaction(STORE, 'readwrite');
    const existing = (await tx.store.get(m.fingerprint)) as Row | undefined;
    if (!existing) await tx.store.put({ ...m, file } satisfies Row);
    await tx.done;
    return existing ? meta(existing) : m;
  });

export const renameSong = (userId: string, fp: string, title: string) =>
  withDb(userId, async (db) => {
    const tx = db.transaction(STORE, 'readwrite');
    const row = (await tx.store.get(fp)) as Row | undefined;
    if (row) await tx.store.put({ ...row, title: title.trim().slice(0, TITLE_MAX) });
    await tx.done;
  });

/** Merges analysis results or a verified key into a stored song; a song deleted meanwhile stays deleted. */
export const updateSong = (userId: string, fp: string, patch: Partial<Pick<SongMeta, 'beats' | 'bpm' | 'key' | 'verifiedKey'>>) =>
  withDb(userId, async (db) => {
    const tx = db.transaction(STORE, 'readwrite');
    const row = (await tx.store.get(fp)) as Row | undefined;
    if (row) await tx.store.put({ ...row, ...patch });
    await tx.done;
  });

export const deleteSong = (userId: string, fp: string) => withDb(userId, (db) => db.delete(STORE, fp));
