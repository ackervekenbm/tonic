// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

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
  /** 0–1 while the key is being found; null until the worker first reports. */
  progress: number | null;
}
type Found = { fp: string; beats?: BeatTrack | null; key?: KeyAnalysis | null; progress: number | null };
let nextId = 0;

/**
 * Finds a song's beats and key in the analysis worker (one request for whatever is missing), once: the results are kept on the song's record, so a later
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
    const id = ++nextId;
    const left = new Set([...(needBeats ? ['beats'] : []), ...(needKey ? ['key'] : [])]);
    const set = (patch: Partial<Found>) => live && setFound((f) => ({ ...(f?.fp === fp ? f : { fp, progress: null }), ...patch }));
    const fail = (err: unknown) => {
      console.error('song analysis failed', err);
      worker?.terminate();
      set({ ...(left.has('beats') ? { beats: null } : {}), ...(left.has('key') ? { key: null } : {}) });
    };
    decodeSong(file).then(({ samples, sr }) => {
      if (!live) return;
      const w = (worker = new Worker(new URL('./analysis.worker.ts', import.meta.url), { type: 'module' }));
      w.onmessage = (e: MessageEvent<AnalysisResponse>) => {
        const r = e.data;
        if (!live || r.id !== id) return;
        if ('progress' in r) return void set({ progress: r.progress });
        if ('error' in r) return fail(r.error);
        const { beats, key } = r.result;
        if (beats) left.delete('beats');
        if (key) left.delete('key');
        if (!left.size) w.terminate();
        set({ ...(beats ? { beats } : {}), ...(key ? { key } : {}) });
        updateSong(userId, fp, beats ? { beats: beats.beats, bpm: beats.bpm } : { key }).catch((err: unknown) => console.error('saving the analysis failed', err));
      };
      w.onerror = fail;
      const kind = needBeats && needKey ? 'both' : needBeats ? 'beats' : 'key';
      w.postMessage({ id, kind, samples, sr } satisfies AnalysisRequest, [samples.buffer]);
    }, fail);
    return () => {
      live = false;
      worker?.terminate();
    };
  }, [userId, fp, file, needBeats, needKey]);

  const mine = found?.fp === fp ? found : null;
  const beats = cachedBeats ?? mine?.beats;
  const key = cachedKey ?? mine?.key;
  const status = (v: unknown): AnalysisStatus => (v === undefined ? 'finding' : v === null ? 'failed' : 'done');
  return { status: status(beats), beats: beats ?? null, keyStatus: status(key), key: key ?? null, progress: mine?.progress ?? null };
}
