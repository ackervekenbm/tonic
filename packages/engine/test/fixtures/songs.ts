// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { createRng } from '../../src/rng';
import type { AnalyserMode } from '../../src/analyser';
import type { SynthEvent } from './synth';

const SCALE: Record<AnalyserMode, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
};
const I = [0, 4, 7], i = [0, 3, 7], IV = [5, 9, 12], iv = [5, 8, 12], V = [7, 11, 14], v = [7, 10, 14];
const vi = [9, 12, 16], VI = [8, 12, 15], bVII = [10, 14, 17], bIII = [3, 7, 10];
/** (a) a cadence loop and (b) a 4-bar progression per mode, as semitones above the tonic (root first). */
export const PROGRESSIONS: Record<AnalyserMode, { cadence: number[][]; bars: number[][] }> = {
  major: { cadence: [I, IV, V, I], bars: [I, vi, IV, V] },
  minor: { cadence: [i, iv, V, i], bars: [i, VI, iv, V] },
  // modal grooves lean on their tonic chord, as real ones do; without it the same chords read as another mode
  mixolydian: { cadence: [I, bVII, IV, I], bars: [I, v, I, bVII] },
  dorian: { cadence: [i, IV, i, bVII], bars: [i, bIII, i, IV] },
};

const near = (pc: number, low: number) => low + (((pc - low) % 12) + 12) % 12;

/** Block chords (root doubled below), one per `secs`, looped for `length` seconds. */
export function cadenceLoop(tonic: number, chords: number[][], length: number, secs = 1): SynthEvent[] {
  const ev: SynthEvent[] = [];
  for (let n = 0; n * secs < length; n++) {
    const c = chords[n % chords.length]!, t = n * secs;
    ev.push({ midi: near(tonic + c[0]!, 48), start: t, dur: secs * 0.95, gain: 0.15 });
    for (const off of c) ev.push({ midi: near(tonic + off, 57), start: t, dur: secs * 0.95, gain: 0.12 });
  }
  return ev;
}

/** Bass on chord roots, a block-chord pad and a seeded scale-degree melody, 2 s bars looped for `length` seconds. */
export function arrangement(tonic: number, mode: AnalyserMode, length: number, seed = 1): SynthEvent[] {
  const rng = createRng(seed + tonic * 31);
  const bars = PROGRESSIONS[mode].bars, scale = SCALE[mode];
  const ev: SynthEvent[] = [];
  for (let n = 0; n * 2 < length; n++) {
    const c = bars[n % bars.length]!, t = n * 2;
    ev.push({ midi: near(tonic + c[0]!, 36), start: t, dur: 0.95, gain: 0.25 }, { midi: near(tonic + c[0]!, 36), start: t + 1, dur: 0.95, gain: 0.25 });
    for (const off of c) ev.push({ midi: near(tonic + off, 55), start: t, dur: 1.95, gain: 0.08 });
    for (let beat = 0; beat < 4; beat++) {
      const off = beat % 2 === 0 ? rng.pick(c) : rng.pick(scale);
      ev.push({ midi: near(tonic + off, 72), start: t + beat * 0.5, dur: 0.45, gain: 0.15 });
    }
  }
  return ev;
}
