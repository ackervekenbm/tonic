// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { describe, expect, it } from 'vitest';
import { fftMagnitudes } from '../src/analyser/fft';
import { chromagram, estimateTuning } from '../src/analyser/chroma';
import { renderSynth } from './fixtures/synth';

const SR = 11025;
const triad = (detuneCents = 0) =>
  renderSynth({ sr: SR, detuneCents, events: [60, 64, 67].map((midi) => ({ midi, start: 0, dur: 2 })) });
const meanOf = (vs: Float32Array[]) => {
  const m = new Array<number>(12).fill(0);
  for (const v of vs) v.forEach((x, i) => (m[i]! += x / vs.length));
  return m;
};
const top3 = (m: number[]) => m.map((v, i) => [v, i] as const).sort((a, b) => b[0] - a[0]).slice(0, 3).map(([, i]) => i).sort((a, b) => a - b);

describe('analyser chroma', () => {
  it('an A4 sine peaks at its FFT bin', () => {
    const frame = Float32Array.from({ length: 8192 }, (_, i) => Math.sin((2 * Math.PI * 440 * i) / SR));
    const mags = fftMagnitudes(frame);
    expect(mags.length).toBe(4097);
    expect(mags.indexOf(Math.max(...mags))).toBe(Math.round((440 * 8192) / SR));
  });

  it('a C-major triad gives C, E and G as the top three', () => {
    expect(top3(meanOf(chromagram(triad(), SR).chroma))).toEqual([0, 4, 7]);
  });

  it('a triad detuned +40 cents is found by the tuning estimate', () => {
    const x = triad(40);
    const cents = estimateTuning(x, SR);
    expect(Math.abs(cents - 40)).toBeLessThanOrEqual(10);
    expect(top3(meanOf(chromagram(x, SR, { tuningCents: cents }).chroma))).toEqual([0, 4, 7]);
    expect(Math.abs(estimateTuning(triad(), SR))).toBeLessThanOrEqual(10);
  });

  it('a bass C2 lights the bass chroma at C, with most energy below 260 Hz', () => {
    const x = renderSynth({ sr: SR, events: [{ midi: 36, start: 0, dur: 2 }] });
    const bass = meanOf(chromagram(x, SR).bass);
    expect(bass.indexOf(Math.max(...bass))).toBe(0);
    const mags = fftMagnitudes(x.subarray(4096, 4096 + 8192));
    const band = (lo: number, hi: number) => mags.reduce((a, m, k) => ((k * SR) / 8192 >= lo && (k * SR) / 8192 < hi ? a + m * m : a), 0);
    expect(band(260, 2000)).toBeLessThan(band(40, 260));
  });

  it('silence gives all-zero vectors and no NaN', () => {
    const { chroma, bass, times } = chromagram(new Float32Array(SR * 2), SR);
    expect(times.length).toBeGreaterThan(0);
    for (const v of [...chroma, ...bass]) expect([...v].every((x) => x === 0)).toBe(true);
    expect(estimateTuning(new Float32Array(SR * 2), SR)).toBe(0);
  });
});
