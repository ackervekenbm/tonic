// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { fftMagnitudes } from './fft';

const FRAME = 1024;
const HOP = 256;
const MIN_BPM = 60;
const MAX_BPM = 180;
const PRIOR_BPM = 110;
const PRIOR_OCTAVES = 1; // log-Gaussian width of the tempo prior
const TIGHTNESS = 100;
const COMPRESS = 10; // log1p(10 · |X|)
// A frame's time: its centre plus half a hop, where the flux of an onset peaks (checked on click tracks).
const OFFSET = FRAME / 2 + HOP / 2;
const SILENT = 1e-3; // peak under -60 dBFS counts as silence

export interface BeatTrack { bpm: number; beats: number[] }

/** Onset strength per hop: positive spectral flux of log-compressed magnitudes. */
function onsetEnvelope(samples: Float32Array): Float64Array {
  const n = Math.max(0, Math.floor((samples.length - FRAME) / HOP) + 1);
  const env = new Float64Array(n);
  let prev: Float64Array | null = null;
  for (let i = 0; i < n; i++) {
    const mag = fftMagnitudes(samples.subarray(i * HOP, i * HOP + FRAME));
    const cur = Float64Array.from(mag, (m) => Math.log1p(COMPRESS * m));
    if (prev) {
      let flux = 0;
      for (let k = 0; k < cur.length; k++) flux += Math.max(0, cur[k]! - prev[k]!);
      env[i] = flux;
    }
    prev = cur;
  }
  return env;
}

/** The autocorrelation lag (in hops, fractional) of the most likely tempo, weighted towards 110 bpm. */
function tempoLag(env: Float64Array, fps: number): number {
  const lo = Math.floor((60 * fps) / MAX_BPM), hi = Math.ceil((60 * fps) / MIN_BPM);
  const centre = (60 * fps) / PRIOR_BPM;
  const ac = (lag: number) => {
    let s = 0;
    for (let i = lag; i < env.length; i++) s += env[i]! * env[i - lag]!;
    return s;
  };
  let best = lo, bestScore = -Infinity;
  const raw = new Map<number, number>();
  for (let lag = Math.max(1, lo - 1); lag <= hi + 1; lag++) raw.set(lag, ac(lag));
  for (let lag = Math.max(1, lo); lag <= hi; lag++) {
    const w = Math.exp(-0.5 * (Math.log2(lag / centre) / PRIOR_OCTAVES) ** 2);
    const score = w * raw.get(lag)!;
    if (score > bestScore) [best, bestScore] = [lag, score];
  }
  // Parabolic interpolation for a fractional period.
  const a = raw.get(best - 1) ?? 0, b = raw.get(best)!, c = raw.get(best + 1) ?? 0;
  const den = a - 2 * b + c;
  return den < 0 ? best + (0.5 * (a - c)) / den : best;
}

/**
 * Beat times (seconds) and tempo. Spectral flux (1024 / 256), an autocorrelation tempo in 60–180 bpm with a
 * log-Gaussian prior at 110, then Ellis (2007) dynamic programming with tightness 100. Silence gives no beats.
 */
export function trackBeats(samples: Float32Array, sr: number): BeatTrack {
  let peak = 0;
  for (const v of samples) peak = Math.max(peak, Math.abs(v));
  const none = { bpm: 0, beats: [] };
  if (peak < SILENT) return none;
  const env = onsetEnvelope(samples);
  const fps = sr / HOP;
  if (env.length < (2 * 60 * fps) / MIN_BPM) return none;
  let mean = 0;
  for (const v of env) mean += v / env.length;
  let sd = 0;
  for (const v of env) sd += (v - mean) ** 2 / env.length;
  sd = Math.sqrt(sd);
  if (!(sd > 1e-9)) return none;
  const o = Float64Array.from(env, (v) => v / sd);

  // The tempo comes from the centred envelope: with its mean kept, a dense mix's autocorrelation is flat and the prior alone picks.
  // Half or double tempo above ~165 bpm is inherent to the prior at 110; half-tempo beats still land on beats.
  const period = tempoLag(Float64Array.from(env, (v) => (v - mean) / sd), fps);
  // score[t] = o[t] + max over t - 2p..t - p/2 of score[prev] - tightness * log((t - prev) / p)^2
  const score = new Float64Array(o.length);
  const back = new Int32Array(o.length).fill(-1);
  for (let t = 0; t < o.length; t++) {
    let best = 0, from = -1;
    for (let p = t - Math.round(2 * period); p <= t - Math.round(period / 2); p++) {
      if (p < 0) continue;
      const s = score[p]! - TIGHTNESS * Math.log((t - p) / period) ** 2;
      if (from < 0 || s > best) [best, from] = [s, p];
    }
    // A chain that only loses (silence before the music) is dropped: the beat starts a new one.
    score[t] = o[t]! + Math.max(0, best);
    back[t] = best > 0 ? from : -1;
  }
  // End on the best-scoring frame in the last period, then walk back.
  let end = o.length - 1;
  for (let t = Math.max(0, o.length - Math.round(period)); t < o.length; t++) if (score[t]! > score[end]!) end = t;
  const frames: number[] = [];
  for (let t = end; t >= 0; t = back[t]!) frames.push(t);
  frames.reverse();
  // Trim beats in silence at either end (a chain coasts on through it): under half the RMS onset at the beats.
  const strong = (t: number) => Math.max(o[t - 1] ?? 0, o[t]!, o[t + 1] ?? 0);
  const rms = Math.sqrt(frames.reduce((a, t) => a + strong(t) ** 2, 0) / frames.length);
  while (frames.length && strong(frames.at(-1)!) < rms / 2) frames.pop();
  while (frames.length && strong(frames[0]!) < rms / 2) frames.shift();

  // Each beat refined to a fractional frame on the onset peak; a frame's time is its centre.
  const beats = frames.map((t) => {
    const a = o[t - 1] ?? 0, b = o[t]!, c = o[t + 1] ?? 0;
    const den = a - 2 * b + c;
    const f = den < 0 ? t + Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / den)) : t;
    return (f * HOP + OFFSET) / sr;
  });
  if (beats.length < 2) return none;
  const bpm = Math.min(MAX_BPM, Math.max(MIN_BPM, (60 * (beats.length - 1)) / (beats.at(-1)! - beats[0]!)));
  return { bpm, beats };
}
