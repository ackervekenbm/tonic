import type { BeatTrack, KeyAnalysis } from '@tonic/engine';
import { useEffect, useState } from 'react';
import type { AnalysisRequest, AnalysisResponse } from './analysis.worker';
import { decodeSong } from './decode';
import { updateSong, type SongMeta } from './store';

export type AnalysisStatus = 'finding' | 'done' | 'failed';
export interface Analysis {
  status: AnalysisStatus;
  beats: BeatTrack | null;
  keyStatus: AnalysisStatus;
  key: KeyAnalysis | null;
  /** 0–1 while the key is being found. */
  progress: number;
}
type Found = { fp: string; beats?: BeatTrack | null; key?: KeyAnalysis | null; progress: number };
let nextId = 0;

/**
 * Finds a song's beats and key in the analysis worker, once: the results are kept on the song's record, so a later
 * visit reads them from there, and the song is decoded once per visit for whatever is missing. Leaving the page or
 * changing song terminates the worker (a busy worker can't read a cancel message), and a response whose id isn't a
 * current request is dropped (Review Focus 4). `undefined` in `found` is still finding; `null` failed.
 */
export function useAnalysis(userId: string, song: SongMeta, file: Blob): Analysis {
  const fp = song.fingerprint;
  const cachedBeats = song.beats ? { bpm: song.bpm ?? 0, beats: song.beats } : null;
  const cachedKey = song.key ?? null;
  const [found, setFound] = useState<Found | null>(null);
  const needBeats = cachedBeats === null;
  const needKey = cachedKey === null;

  useEffect(() => {
    if (!needBeats && !needKey) return;
    let live = true;
    let worker: Worker | null = null;
    const beatsId = needBeats ? ++nextId : -1;
    const keyId = needKey ? ++nextId : -1;
    let pending = Number(needBeats) + Number(needKey);
    const set = (patch: Partial<Found>) => live && setFound((f) => ({ ...(f?.fp === fp ? f : { fp, progress: 0 }), ...patch }));
    const settle = () => --pending === 0 && worker?.terminate();
    const failAll = (err: unknown) => {
      console.error('song analysis failed', err);
      worker?.terminate();
      set({ ...(needBeats ? { beats: null } : {}), ...(needKey ? { key: null } : {}) });
    };
    decodeSong(file).then(({ samples, sr }) => {
      if (!live) return;
      const w = (worker = new Worker(new URL('./analysis.worker.ts', import.meta.url), { type: 'module' }));
      w.onmessage = (e: MessageEvent<AnalysisResponse>) => {
        const r = e.data;
        if (!live || (r.id !== beatsId && r.id !== keyId)) return;
        const isKey = r.id === keyId;
        if ('progress' in r) return void (isKey && set({ progress: r.progress }));
        settle();
        if ('error' in r) {
          console.error('song analysis failed', r.error);
          return void set(isKey ? { key: null } : { beats: null });
        }
        if (isKey) {
          const key = r.result as KeyAnalysis;
          set({ key, progress: 1 });
          updateSong(userId, fp, { key }).catch((err: unknown) => console.error('saving the key failed', err));
        } else {
          const beats = r.result as BeatTrack;
          set({ beats });
          updateSong(userId, fp, { beats: beats.beats, bpm: beats.bpm }).catch((err: unknown) => console.error('saving beats failed', err));
        }
      };
      w.onerror = failAll;
      // Each request transfers its own buffer, so the first one gets a copy.
      if (needBeats) {
        const s = needKey ? samples.slice() : samples;
        w.postMessage({ id: beatsId, kind: 'beats', samples: s, sr } satisfies AnalysisRequest, [s.buffer]);
      }
      if (needKey) w.postMessage({ id: keyId, kind: 'key', samples, sr } satisfies AnalysisRequest, [samples.buffer]);
    }, failAll);
    return () => {
      live = false;
      worker?.terminate();
    };
  }, [userId, fp, file, needBeats, needKey]);

  const mine = found?.fp === fp ? found : null;
  const beats = cachedBeats ?? mine?.beats;
  const key = cachedKey ?? mine?.key;
  const status = (v: unknown): AnalysisStatus => (v === undefined ? 'finding' : v === null ? 'failed' : 'done');
  return { status: status(beats), beats: beats ?? null, keyStatus: status(key), key: key ?? null, progress: mine?.progress ?? 0 };
}
