import type { BeatTrack } from '@tonic/engine';
import { useEffect, useState } from 'react';
import type { AnalysisRequest, AnalysisResponse } from './analysis.worker';
import { decodeSong } from './decode';
import { updateSong, type SongMeta } from './store';

export type AnalysisStatus = 'finding' | 'done' | 'failed';
let nextId = 0;

/**
 * Finds a song's beats in the analysis worker, once: the result is kept on the song's record, so a later visit
 * reads it from there. Leaving the page or changing song terminates the worker (a busy worker can't read a
 * cancel message), and a response whose id isn't the current request is dropped (Review Focus 4).
 */
export function useAnalysis(userId: string, song: SongMeta, file: Blob): { status: AnalysisStatus; beats: BeatTrack | null } {
  const fp = song.fingerprint;
  const cached = song.beats ? { bpm: song.bpm ?? 0, beats: song.beats } : null;
  const [found, setFound] = useState<{ fp: string; status: AnalysisStatus; beats: BeatTrack | null } | null>(null);
  const hasCached = cached !== null;

  useEffect(() => {
    if (hasCached) return;
    let live = true;
    let worker: Worker | null = null;
    const id = ++nextId;
    const fail = (err: unknown) => {
      console.error('beat analysis failed', err);
      worker?.terminate();
      if (live) setFound({ fp, status: 'failed', beats: null });
    };
    decodeSong(file).then(({ samples, sr }) => {
      if (!live) return;
      const w = (worker = new Worker(new URL('./analysis.worker.ts', import.meta.url), { type: 'module' }));
      w.onmessage = (e: MessageEvent<AnalysisResponse>) => {
        const r = e.data;
        if (!live || r.id !== id || 'progress' in r) return;
        if ('error' in r) return fail(r.error);
        w.terminate();
        setFound({ fp, status: 'done', beats: r.result });
        updateSong(userId, fp, { beats: r.result.beats, bpm: r.result.bpm }).catch((err: unknown) => console.error('saving beats failed', err));
      };
      w.onerror = fail;
      w.postMessage({ id, kind: 'beats', samples, sr } satisfies AnalysisRequest, [samples.buffer]);
    }, fail);
    return () => {
      live = false;
      worker?.terminate();
    };
  }, [userId, fp, file, hasCached]);

  if (cached) return { status: 'done', beats: cached };
  return found?.fp === fp ? found : { status: 'finding', beats: null };
}
