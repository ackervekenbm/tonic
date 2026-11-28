// The analyser modules directly, not the engine barrel, so this chunk stays small.
import { trackBeats, type BeatTrack } from '@tonic/engine/src/analyser/beats';

/** Main thread → worker. `samples` (mono at `sr`) is transferred. Slice 4 adds `'key'`. */
export type AnalysisRequest = { id: number; kind: 'beats'; samples: Float32Array; sr: number };
export type AnalysisResult = BeatTrack;
/** Worker → main thread, tagged with the request's id. */
export type AnalysisResponse = { id: number; result: AnalysisResult } | { id: number; progress: number } | { id: number; error: string };

const post = (r: AnalysisResponse) => self.postMessage(r);

self.onmessage = (e: MessageEvent<AnalysisRequest>) => {
  const { id, kind, samples, sr } = e.data;
  try {
    if (kind === 'beats') post({ id, result: trackBeats(samples, sr) });
    else post({ id, error: `unknown kind ${String(kind)}` });
  } catch (err) {
    post({ id, error: String(err) });
  }
};
