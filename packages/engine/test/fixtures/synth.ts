// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { createRng } from '../../src/rng';

export interface SynthEvent { midi: number; start: number; dur: number; gain?: number; harmonics?: number }
export interface SynthSpec { sr: number; events: SynthEvent[]; detuneCents?: number; noise?: number; length?: number }

/** Test-only additive synth: harmonics at 1/k, 10 ms attack, 50 ms release, optional seeded white noise at `noise` RMS. */
export function renderSynth(spec: SynthSpec): Float32Array {
  const { sr, events, detuneCents = 0 } = spec;
  const end = spec.length ?? Math.max(0, ...events.map((e) => e.start + e.dur + 0.05));
  const out = new Float32Array(Math.ceil(end * sr));
  const attack = 0.01 * sr, release = 0.05 * sr;
  for (const e of events) {
    const f0 = 440 * 2 ** ((e.midi - 69) / 12 + detuneCents / 1200);
    const gain = (e.gain ?? 0.2) / 2.45; // 1/k sum over 6 harmonics, so a note peaks near `gain`
    const s0 = Math.round(e.start * sr), held = Math.round(e.dur * sr);
    const n = Math.min(held + release, out.length - s0);
    for (let k = 1; k <= (e.harmonics ?? 6); k++) {
      const w = (2 * Math.PI * f0 * k) / sr;
      if (w >= Math.PI) break;
      // phasor recurrence: much cheaper than Math.sin per sample
      const c = Math.cos(w), s = Math.sin(w);
      let re = 1, im = 0;
      const a = gain / k;
      for (let i = 0; i < n; i++) {
        const env = i < attack ? i / attack : i < held ? 1 : 1 - (i - held) / release;
        out[s0 + i]! += a * env * im;
        const r = re * c - im * s;
        im = re * s + im * c;
        re = r;
      }
    }
  }
  if (spec.noise) {
    const rng = createRng(12345);
    const scale = spec.noise * Math.sqrt(3); // uniform [-1,1) has RMS 1/sqrt(3)
    for (let i = 0; i < out.length; i++) out[i]! += (rng.next() * 2 - 1) * scale;
  }
  return out;
}
