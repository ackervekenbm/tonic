// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { describe, expect, it } from 'vitest';
import { trackBeats } from '../src/analyser/beats';
import { createRng } from '../src/rng';

const SR = 11025;
/** A click track then `tail` seconds of silence: a 15 ms decaying 1.5 kHz burst on every beat from 0.5 s. */
function clicks(bpm: number, seconds = 20, tail = 2, noise = 0) {
  const x = new Float32Array((seconds + tail) * SR);
  const rng = createRng(bpm);
  if (noise) for (let i = 0; i < x.length; i++) x[i] = noise * (2 * rng.next() - 1);
  const times: number[] = [];
  for (let t = 0.5; t < seconds - 0.1; t += 60 / bpm) {
    times.push(t);
    const s = Math.round(t * SR);
    for (let i = 0; i < 0.015 * SR; i++) x[s + i]! += 0.8 * Math.sin((2 * Math.PI * 1500 * i) / SR) * Math.exp(-i / (0.004 * SR));
  }
  return { x, times };
}

describe('trackBeats', () => {
  it.each([100, 128])('a %i bpm click track gives the tempo within 2 bpm and every click within 30 ms', (bpm) => {
    const { x, times } = clicks(bpm);
    const r = trackBeats(x, SR);
    expect(Math.abs(r.bpm - bpm)).toBeLessThan(2);
    for (const t of times) expect(Math.min(...r.beats.map((b) => Math.abs(b - t)))).toBeLessThan(0.03);
    // No extra beats between the clicks or in the silence around them.
    for (const b of r.beats) expect(Math.min(...times.map((t) => Math.abs(b - t)))).toBeLessThan(0.03);
  });

  it.each([90, 150])('a %i bpm click track over a 0.3 noise bed gives the tempo within 2 bpm and every click within 30 ms', (bpm) => {
    const { x, times } = clicks(bpm, 20, 0, 0.3);
    const r = trackBeats(x, SR);
    expect(Math.abs(r.bpm - bpm)).toBeLessThan(2);
    for (const t of times) expect(Math.min(...r.beats.map((b) => Math.abs(b - t)))).toBeLessThan(0.03);
  });

  it('silence gives no beats', () => {
    expect(trackBeats(new Float32Array(10 * SR), SR)).toEqual({ bpm: 0, beats: [] });
    expect(trackBeats(new Float32Array(100), SR)).toEqual({ bpm: 0, beats: [] });
  });
});
