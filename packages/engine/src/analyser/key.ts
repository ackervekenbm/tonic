// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import type { PitchClass } from '../theory';
import { chromagram, estimateTuning, type Chromagram } from './chroma';
import { DEFAULT_PROFILE, PROFILES, type ProfileId } from './profiles';

export type AnalyserMode = 'major' | 'minor' | 'mixolydian' | 'dorian';
export interface KeyGuess { tonic: PitchClass; mode: AnalyserMode; confidence: number }
export interface KeySegment { start: number; end: number; tonic: PitchClass; mode: AnalyserMode; confidence: number }
export interface KeyAnalysis {
  best: KeyGuess | null;
  candidates: KeyGuess[];
  tuningCents: number;
  timeline: KeySegment[];
  clear: boolean;
}
export interface AnalyseOptions {
  profile?: ProfileId;
  onProgress?: (fraction: number) => void;
  signal?: { aborted: boolean };
}

const WINDOW = 15, HOP = 5;
const TREBLE_W = 0.8, BASS_W = 0.2, TONIC_BONUS = 0.1; // shortcut: bass 0.2 (plan: 0.3) tuned on clean synthetic bass lines, re-check 0.2 vs 0.3 with test:analyser:songs on real mixes
const MODAL_MARGIN = 0.02, TEMPERATURE = 0.05, CLEAR = 0.35;
const SILENT_RMS = 1e-3; // -60 dBFS over the whole file
// shortcut: noise and chromatic clusters measured ~0.06-0.18, synthetic music >= 0.35; calibrate on the real-song suite
const FLAT_CV = 0.25; // a mean chroma flatter than this (std / mean) has no key to find
const MODES: AnalyserMode[] = ['major', 'minor', 'mixolydian', 'dorian'];

const swap = (p: number[], i: number, j: number) => p.map((v, k) => (k === i ? p[j]! : k === j ? p[i]! : v));
const zscore = (p: number[]) => {
  const mean = p.reduce((a, v) => a + v, 0) / p.length;
  const d = p.map((v) => v - mean);
  const norm = Math.hypot(...d);
  return norm === 0 ? d : d.map((v) => v / norm);
};
const flat7 = (p: number[]) => (p[11]! > p[10]! ? swap(p, 10, 11) : p);
/**
 * Zero-mean, unit-norm profiles for each mode, then natural minor: mixolydian swaps major's 7 and flat 7; dorian
 * swaps minor's flat 6 and 6, and puts the larger seventh weight on flat 7 (dorian's seventh is flat; only
 * Temperley's minor favours 7). Natural minor is minor with that same flat 7, the one degree from dorian.
 */
function modeProfiles(id: ProfileId): number[][] {
  const { major, minor } = PROFILES[id];
  return [major, minor, swap(major, 10, 11), flat7(swap(minor, 8, 9)), flat7(minor)].map(zscore);
}

/** Scores for 60 keys (index profile·12 + tonic, modes in MODES order, then natural minor); null for a silent window. */
function windowScores(treble: number[], bass: number[], profiles: number[][]): number[] | null {
  const v = zscore(treble.map((t, i) => TREBLE_W * t + BASS_W * bass[i]!));
  if (v.every((x) => x === 0)) return null;
  const s: number[] = [];
  for (let m = 0; m < profiles.length; m++)
    for (let t = 0; t < 12; t++) {
      let r = 0;
      for (let i = 0; i < 12; i++) r += profiles[m]![(i - t + 12) % 12]! * v[i]!;
      s.push(r + TONIC_BONUS * bass[t]!);
    }
  return s;
}

/**
 * 24 keys (major-like, then minor-like): a modal key replaces its parent only when it beats it by MODAL_MARGIN, and
 * dorian must also beat natural minor to be named, else a flat 7 alone (any natural-minor song) would read as dorian.
 */
function collapse(s: number[]): { score: number; tonic: PitchClass; mode: AnalyserMode }[] {
  const out = [];
  for (let parent = 0; parent < 2; parent++)
    for (let t = 0; t < 12; t++) {
      const p = s[parent * 12 + t]!, modal = s[(parent + 2) * 12 + t]!;
      const beats = modal > p + MODAL_MARGIN;
      const nat = parent === 1 ? s[48 + t]! : -Infinity;
      const useModal = beats && modal > nat + MODAL_MARGIN;
      // Dorian that beats minor but not natural minor is natural minor: its score stays, only the label changes.
      out.push({ score: beats ? modal : p, tonic: t as PitchClass, mode: MODES[useModal ? parent + 2 : parent]! });
    }
  return out;
}

function softmax(xs: number[]): number[] {
  const max = Math.max(...xs);
  const e = xs.map((x) => Math.exp((x - max) / TEMPERATURE));
  const sum = e.reduce((a, v) => a + v, 0);
  return e.map((v) => v / sum);
}

function spread(v: number[]): number {
  const mu = v.reduce((a, x) => a + x, 0) / v.length;
  return mu === 0 ? 0 : Math.sqrt(v.reduce((a, x) => a + (x - mu) ** 2, 0) / v.length) / mu;
}

function mean(vs: Float32Array[], from: number, to: number): number[] {
  const m = new Array<number>(12).fill(0);
  for (let f = from; f < to; f++) for (let i = 0; i < 12; i++) m[i]! += vs[f]![i]! / (to - from);
  return m;
}

/** Key from a precomputed chromagram (lets the accuracy suite score every profile from one chroma). */
export function keyFromChroma(c: Chromagram, duration: number, tuningCents: number, opts: AnalyseOptions = {}): KeyAnalysis {
  const profiles = modeProfiles(opts.profile ?? DEFAULT_PROFILE);
  const count = Math.max(1, Math.floor((duration - WINDOW) / HOP) + 1);
  const total = new Array<number>(profiles.length * 12).fill(0);
  const windows: Win[] = [];
  const trebleSum = new Array<number>(12).fill(0);
  let used = 0, f0 = 0, f1 = 0;
  const empty = (timeline: KeySegment[]): KeyAnalysis => ({ best: null, candidates: [], tuningCents, timeline, clear: false });
  for (let w = 0; w < count; w++) {
    // cancelling mid-chroma is worker.terminate(); this check only stops the (cheap) window phase
    if (opts.signal?.aborted) return empty([]);
    const start = w * HOP;
    while (f0 < c.times.length && c.times[f0]! < start) f0++;
    while (f1 < c.times.length && c.times[f1]! < start + WINDOW) f1++;
    const treble = f1 > f0 ? mean(c.chroma, f0, f1) : null;
    const s = treble ? windowScores(treble, mean(c.bass, f0, f1), profiles) : null;
    if (s) {
      used++;
      treble!.forEach((v, i) => (trebleSum[i]! += v));
      s.forEach((v, i) => (total[i]! += v));
      const keys = collapse(s), probs = softmax(keys.map((k) => k.score));
      const i = probs.indexOf(Math.max(...probs));
      windows.push({ start, tonic: keys[i]!.tonic, mode: keys[i]!.mode, confidence: probs[i]! });
    }
    opts.onProgress?.((w + 1) / count);
  }
  if (used === 0) return empty([]);
  const keys = collapse(total.map((v) => v / used));
  const probs = softmax(keys.map((k) => k.score));
  const ranked = keys.map((k, i) => ({ tonic: k.tonic, mode: k.mode, confidence: probs[i]! })).sort((a, b) => b.confidence - a.confidence);
  const best = ranked[0]!.confidence >= CLEAR && spread(trebleSum) >= FLAT_CV ? ranked[0]! : null;
  return { best, candidates: ranked.slice(0, 3), tuningCents, timeline: timeline(windows, duration), clear: best !== null };
}

export interface Win { start: number; tonic: PitchClass; mode: AnalyserMode; confidence: number }
const same = (a: Win | KeySegment, b: Win | KeySegment) => a.tonic === b.tonic && a.mode === b.mode;

/** Per-window keys, each kept unless both neighbours agree on another (a 3-window median), merged into segments. */
export function timeline(ws: Win[], duration: number): KeySegment[] {
  // neighbours only when adjacent in time: silent windows are skipped and leave gaps
  const smooth = ws.map((w, i) => {
    const a = ws[i - 1], b = ws[i + 1];
    return a && b && w.start - a.start === HOP && b.start - w.start === HOP && same(a, b) ? { ...w, tonic: a.tonic, mode: a.mode } : w;
  });
  const segs: (KeySegment & { n: number })[] = [];
  smooth.forEach((w, i) => {
    const start = i === 0 ? 0 : w.start + HOP;
    const end = i === ws.length - 1 ? duration : Math.min(duration, w.start + 2 * HOP);
    const last = segs[segs.length - 1];
    if (last && same(last, w)) {
      last.end = end;
      last.confidence += w.confidence;
      last.n++;
    } else segs.push({ start, end, tonic: w.tonic, mode: w.mode, confidence: w.confidence, n: 1 });
  });
  return segs.map(({ n, ...s }) => ({ ...s, confidence: s.confidence / n }));
}

export function analyseKey(samples: Float32Array, sr: number, opts: AnalyseOptions = {}): KeyAnalysis {
  let e = 0;
  for (let i = 0; i < samples.length; i++) e += samples[i]! * samples[i]!;
  const rms = samples.length ? Math.sqrt(e / samples.length) : 0;
  // progress: tuning 0-0.1, chroma frames 0.1-0.9, windows 0.9-1
  const p = opts.onProgress;
  const tuningCents = rms < SILENT_RMS ? 0 : estimateTuning(samples, sr, p && ((f) => p(0.1 * f)));
  const c = chromagram(samples, sr, { tuningCents, onProgress: p && ((f) => p(0.1 + 0.8 * f)) });
  const result = keyFromChroma(c, samples.length / sr, tuningCents, { ...opts, onProgress: p && ((f) => p(0.9 + 0.1 * f)) });
  return rms < SILENT_RMS ? { ...result, best: null, clear: false } : result;
}

/** MIREX weighted key score: 1 exact, 0.5 a fifth away in the same mode, 0.3 relative major/minor, 0.2 parallel, else 0. */
export function mirexScore(guess: { tonic: PitchClass; mode: AnalyserMode }, truth: { tonic: PitchClass; mode: AnalyserMode }): number {
  const up = (guess.tonic - truth.tonic + 12) % 12;
  if (guess.mode === truth.mode) return up === 0 ? 1 : up === 7 || up === 5 ? 0.5 : 0;
  if ((guess.mode === 'minor' && truth.mode === 'major' && up === 9) || (guess.mode === 'major' && truth.mode === 'minor' && up === 3)) return 0.3;
  return up === 0 ? 0.2 : 0;
}
