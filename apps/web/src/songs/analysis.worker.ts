// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

// The analyser modules directly, not the engine barrel, so this chunk stays small.
import { trackBeats, type BeatTrack } from '@tonic/engine/src/analyser/beats';
import { analyseKey, type KeyAnalysis } from '@tonic/engine/src/analyser/key';

/** Main thread → worker. `samples` (mono at `sr`) is transferred; `both` finds the beats, then the key, from one copy. */
export type AnalysisRequest = { id: number; kind: 'beats' | 'key' | 'both'; samples: Float32Array; sr: number };
/** One result per thing asked for, as each is found (`both`: the beats first, then the key). */
export type AnalysisResult = { beats?: BeatTrack; key?: KeyAnalysis };
/** Worker → main thread, tagged with the request's id. `progress` is the key's (0–1), once per percent. */
export type AnalysisResponse = { id: number; result: AnalysisResult } | { id: number; progress: number } | { id: number; error: string };

const post = (r: AnalysisResponse) => self.postMessage(r);

self.onmessage = (e: MessageEvent<AnalysisRequest>) => {
  const { id, kind, samples, sr } = e.data;
  try {
    if (kind !== 'beats' && kind !== 'key' && kind !== 'both') return post({ id, error: `unknown kind ${String(kind)}` });
    if (kind !== 'key') post({ id, result: { beats: trackBeats(samples, sr) } });
    if (kind !== 'beats') {
      let sent = -1;
      const onProgress = (f: number) => {
        const pct = Math.floor(f * 100);
        if (pct > sent) post({ id, progress: (sent = pct) / 100 });
      };
      post({ id, result: { key: analyseKey(samples, sr, { onProgress }) } });
    }
  } catch (err) {
    post({ id, error: String(err) });
  }
};
