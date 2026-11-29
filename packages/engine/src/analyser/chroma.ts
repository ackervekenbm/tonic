// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { fftMagnitudes } from './fft';

export interface ChromaOptions { frame?: 8192; hop?: 2048; tuningCents?: number; onProgress?: (fraction: number) => void }
export interface Chromagram { chroma: Float32Array[]; bass: Float32Array[]; times: number[] }

const FRAME = 8192, HOP = 2048;
const RMS_FLOOR = 1e-4; // -80 dBFS: quieter frames carry no pitch
const BAND_FLOOR = 1e-3; // summed magnitude below this leaves a band's vector zero
const PEAK_FLOOR = 0.01;
const TREBLE: [number, number] = [65, 2000], BASS: [number, number] = [40, 260];

function* frames(samples: Float32Array, frame: number, hop: number, sr: number, onProgress?: (fraction: number) => void) {
  const count = Math.max(1, Math.floor((samples.length - frame) / hop) + 1);
  const buf = new Float32Array(frame);
  for (let f = 0; f < count; f++) {
    buf.fill(0);
    buf.set(samples.subarray(f * hop, f * hop + frame));
    let e = 0;
    for (let i = 0; i < frame; i++) e += buf[i]! * buf[i]!;
    yield { buf, time: (f * hop + frame / 2) / sr, quiet: Math.sqrt(e / frame) < RMS_FLOOR };
    if (onProgress && (f % 16 === 15 || f === count - 1)) onProgress((f + 1) / count);
  }
}

/** Global tuning offset in cents (-50..50): the mode of the peak deviations from equal temperament. */
export function estimateTuning(samples: Float32Array, sr: number, onProgress?: (fraction: number) => void): number {
  const hist = new Float64Array(100); // 1-cent bins over [-50, 50)
  // every fourth frame is plenty for one global estimate
  for (const { buf, quiet } of frames(samples, FRAME, HOP * 4, sr, onProgress)) {
    if (quiet) continue;
    const m = fftMagnitudes(buf);
    const lo = Math.ceil((TREBLE[0] * FRAME) / sr), hi = Math.floor((TREBLE[1] * FRAME) / sr);
    const peaks: number[] = [];
    for (let k = lo; k <= hi; k++) if (m[k]! > m[k - 1]! && m[k]! >= m[k + 1]!) peaks.push(k);
    peaks.sort((a, b) => m[b]! - m[a]!);
    for (const k of peaks.slice(0, 5)) {
      if (m[k]! < m[peaks[0]!]! * 0.05) break;
      const [a, b, c] = [Math.log(m[k - 1]! + 1e-12), Math.log(m[k]!), Math.log(m[k + 1]! + 1e-12)];
      const d = a - 2 * b + c;
      const freq = ((k + (d === 0 ? 0 : (0.5 * (a - c)) / d)) * sr) / FRAME;
      const cents = 1200 * Math.log2(freq / 440);
      const dev = cents - 100 * Math.round(cents / 100);
      hist[(Math.round(dev + 50) + 100) % 100]! += m[k]!;
    }
  }
  // smooth circularly over ±3 cents so close estimates vote together
  let best = 0, bestV = 0;
  for (let i = 0; i < 100; i++) {
    let v = 0;
    for (let j = -3; j <= 3; j++) v += hist[(i + j + 100) % 100]!;
    if (v > bestV) [best, bestV] = [i, v];
  }
  return bestV === 0 ? 0 : best - 50;
}

/** Log-compressed, L1-normalised treble (65-2000 Hz) and bass (40-260 Hz) chroma per frame (C = 0). */
export function chromagram(samples: Float32Array, sr: number, opts: ChromaOptions = {}): Chromagram {
  const frame = opts.frame ?? FRAME, hop = opts.hop ?? HOP;
  const shift = (opts.tuningCents ?? 0) / 100;
  const bins = frame / 2;
  const pc = new Int8Array(bins + 1).fill(-1);
  const inTreble = new Uint8Array(bins + 1), inBass = new Uint8Array(bins + 1);
  for (let k = 1; k <= bins; k++) {
    const f = (k * sr) / frame;
    inTreble[k] = f >= TREBLE[0] && f <= TREBLE[1] ? 1 : 0;
    inBass[k] = f >= BASS[0] && f <= BASS[1] ? 1 : 0;
    if (inTreble[k] || inBass[k]) pc[k] = ((Math.round(69 + 12 * Math.log2(f / 440) - shift) % 12) + 12) % 12;
  }
  const out: Chromagram = { chroma: [], bass: [], times: [] };
  for (const { buf, time, quiet } of frames(samples, frame, hop, sr, opts.onProgress)) {
    const t = new Float32Array(12), b = new Float32Array(12);
    if (!quiet) {
      const m = fftMagnitudes(buf);
      let tSum = 0, bSum = 0, max = 0;
      for (let k = 1; k <= bins; k++) if (pc[k]! >= 0 && m[k]! > max) max = m[k]!;
      // spectral peaks only, down to -40 dB under the loudest: a broadband floor would flatten the chroma
      for (let k = 1; k < bins; k++) {
        if (pc[k]! < 0 || m[k]! < max * PEAK_FLOOR || m[k]! <= m[k - 1]! || m[k]! < m[k + 1]!) continue;
        const v = Math.log(1 + 100 * m[k]!);
        if (inTreble[k]) { t[pc[k]!]! += v; tSum += m[k]!; }
        if (inBass[k]) { b[pc[k]!]! += v; bSum += m[k]!; }
      }
      normalise(t, tSum);
      normalise(b, bSum);
    }
    out.chroma.push(t);
    out.bass.push(b);
    out.times.push(time);
  }
  return out;
}

function normalise(v: Float32Array, energy: number) {
  const s = v.reduce((a, x) => a + x, 0);
  if (energy < BAND_FLOOR || s === 0) v.fill(0);
  else for (let i = 0; i < 12; i++) v[i]! /= s;
}
