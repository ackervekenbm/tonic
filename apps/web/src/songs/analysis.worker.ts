// The analyser modules directly, not the engine barrel, so this chunk stays small.
import { trackBeats, type BeatTrack } from '@tonic/engine/src/analyser/beats';
import { analyseKey, type KeyAnalysis } from '@tonic/engine/src/analyser/key';

/** Main thread → worker. `samples` (mono at `sr`) is transferred. */
export type AnalysisRequest = { id: number; kind: 'beats' | 'key'; samples: Float32Array; sr: number };
export type AnalysisResult = BeatTrack | KeyAnalysis;
/** Worker → main thread, tagged with the request's id. */
export type AnalysisResponse = { id: number; result: AnalysisResult } | { id: number; progress: number } | { id: number; error: string };

const post = (r: AnalysisResponse) => self.postMessage(r);

self.onmessage = (e: MessageEvent<AnalysisRequest>) => {
  const { id, kind, samples, sr } = e.data;
  try {
    if (kind === 'beats') post({ id, result: trackBeats(samples, sr) });
    else if (kind === 'key') {
      let sent = -1;
      // One message per percent: the analyser reports every chroma frame.
      const onProgress = (f: number) => {
        const pct = Math.floor(f * 100);
        if (pct > sent) post({ id, progress: (sent = pct) / 100 });
      };
      post({ id, result: analyseKey(samples, sr, { onProgress }) });
    } else post({ id, error: `unknown kind ${String(kind)}` });
  } catch (err) {
    post({ id, error: String(err) });
  }
};
