// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { arrangement } from '../arrangement';
import type { NoteEvent } from '../events';
import { beatGrid, median, scoreTaps } from '../rhythm';
import { createRng } from '../rng';
import { MAJOR_KEYS, degreeToMidi, tonicMidiInRange, type Degree, type Key } from '../theory';
import type { Timbre } from './degreeId';
import type { BaseQuestion } from './kinds';

export type TapTarget = 'beat' | 'downbeat' | 'phrase-end';
/**
 * `bars`: the whole groove, the first bar a count-in of clicks only. `groove` (none: `click`): `arrangement` plays the
 * engine's pop I–V–vi–IV band loop after the count-in instead of the kick, clicks and melody (no melody, so no phrase ends).
 */
export type TapBeatParams = { target: TapTarget; bpm: [number, number]; bars: number; register: [number, number]; timbres: Timbre[]; groove?: 'click' | 'arrangement' };
// 2: the band groove's bass placed from home (arrangement `BASS_SPAN`); the click groove unchanged (its kick and
// downbeat clicks later trimmed, a level only, so no bump: the same notes, times and targets).
export const TAP_BEAT_GENERATOR_VERSION = 2;
/** `rhythm.<target>`; over the band its own skill (`rhythm.downbeat-band`), so it never shares mastery with the click groove's. */
export const tapSkill = (p: Pick<TapBeatParams, 'target' | 'groove'>) => `rhythm.${p.target}${p.groove === 'arrangement' ? '-band' : ''}`;
/**
 * A groove: a click on every beat, a kick on beats 1 and 3 from bar 2, and a melody in two-bar phrases (one note a beat,
 * the last on beat 1 or 3 of the phrase's second bar, then a rest). `groove` plays it all (percussion by `voice`, the melody
 * on `timbre`); `targets` are the times to tap, in seconds from the groove's start. The context and prompt are empty:
 * the answer UI plays the groove itself, as the take.
 */
export interface TapBeatQuestion extends BaseQuestion {
  kind: 'tap-beat'; params: TapBeatParams; key: Key; tonicMidi: number; timbre: Timbre;
  bpm: number; groove: NoteEvent[]; targets: number[];
}

const BEATS = 4;
const PHRASE_BARS = 2;
const STEPS = ['1', '2', '3', '4', '5', '6', '7'] as const;

const ENDINGS = [1, 5];
// Notes a step or two apart, ending on 1 or 5. In the second bar (from note 5) only the last note is a 1 or 5, so a 1 or 5
// there always means the end. Each note's options are the degrees that can still reach the ending.
function phraseDegrees(rng: ReturnType<typeof createRng>, n: number): Degree[] {
  const last = rng.pick(ENDINGS);
  const allowed = (i: number) => (i === n - 1 ? [last] : [1, 2, 3, 4, 5, 6, 7].filter((d) => i < BEATS || !ENDINGS.includes(d)));
  const reach: number[][] = [];
  for (let i = n - 1; i >= 0; i--) reach[i] = i === n - 1 ? [last] : allowed(i).filter((d) => reach[i + 1]!.some((e) => Math.abs(d - e) <= 2));
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const prev = out[i - 1];
    out.push(rng.pick(reach[i]!.filter((d) => prev === undefined || Math.abs(d - prev) <= 2)));
  }
  return out.map((d) => STEPS[d - 1]!);
}

export function generateTapBeat(templateId: string, params: TapBeatParams, seed: number): TapBeatQuestion {
  const rng = createRng(seed);
  // Timbre first, in one draw, so staging regenerates the same groove on piano.
  const timbre = rng.pick(params.timbres);
  const key = rng.pick(MAJOR_KEYS);
  const bpm = rng.int(params.bpm[0], params.bpm[1]);
  // The band's home in E3–D♯4 (52–75), as the other band exercises, so its bass sits under its chords.
  const tonicMidi = params.groove === 'arrangement' ? tonicMidiInRange(key, 52, 75) : tonicMidiInRange(key, params.register[0], params.register[1]);
  const beats = beatGrid(bpm, params.bars, BEATS);
  const beat = 60 / bpm;
  // Kick and downbeat click are trimmed so, where they meet on 1 and 3, the groove peaks under the limiter's 0.8 knee; the
  // other clicks sit 4 dB under beat 1's, its main cue (the kick, on 1 and 3, is faint on a phone).
  const groove: NoteEvent[] = beats.map((time, i) => ({ midi: 0, time, duration: 0.03, velocity: i % BEATS ? 0.375 : 0.6, voice: 'click' }));
  const ends: number[] = [];
  if (params.groove === 'arrangement') {
    // The count-in's clicks, then the band from bar 2.
    groove.splice(BEATS);
    const band = arrangement({ key, progression: ['I', 'V', 'vi', 'IV'], bpm, bars: params.bars - 1, style: 'pop', seed, tonicMidi, timbres: { chords: timbre } });
    groove.push(...band.map((e) => ({ ...e, time: e.time + BEATS * beat })));
  } else {
    beats.forEach((time, i) => i >= BEATS && i % 2 === 0 && groove.push({ midi: 0, time, duration: 0.12, velocity: 0.55, voice: 'kick' }));
    for (let bar = 1; bar + PHRASE_BARS <= params.bars; bar += PHRASE_BARS) {
      const n = rng.pick([5, 7]); // the last note on beat 1 or 3 of the second bar
      const start = bar * BEATS;
      phraseDegrees(rng, n).forEach((d, i) =>
        groove.push({ midi: degreeToMidi(key, d, tonicMidi), time: beats[start + i]!, duration: beat * (i === n - 1 ? 1.8 : 0.8), velocity: 0.8 }),
      );
      ends.push(beats[start + n - 1]!);
    }
  }
  groove.sort((a, b) => a.time - b.time);
  const targets = params.target === 'beat' ? beats.slice(BEATS) : params.target === 'downbeat' ? beats.filter((_, i) => i >= BEATS && i % BEATS === 0) : ends;
  return {
    kind: 'tap-beat', templateId, generatorVersion: TAP_BEAT_GENERATOR_VERSION, seed, params,
    key, tonicMidi, timbre, context: [], prompt: [],
    bpm, groove, targets,
    answer: tapAnswer({ hits: targets.length, extra: 0, medianErrorMs: 0 }, targets.length),
    skillIds: [tapSkill(params)],
  };
}

/** A take as an answer: `"<hits>/<targets> x<extra> <median>ms"`, the median `-` with no hits ("14/16 x1 -35ms"). */
export const tapAnswer = (s: { hits: number; extra: number; medianErrorMs: number | null }, targets: number) =>
  `${s.hits}/${targets} x${s.extra} ${s.medianErrorMs === null ? '-' : Math.round(s.medianErrorMs)}ms`;

export function parseTapAnswer(a: string): { hits: number; targets: number; extra: number; medianMs: number | null } | null {
  const m = /^(\d+)\/(\d+) x(\d+) (-?\d+|-)ms$/.exec(a);
  return m ? { hits: Number(m[1]), targets: Number(m[2]), extra: Number(m[3]), medianMs: m[4] === '-' ? null : Number(m[4]) } : null;
}

const WINDOW_S = 0.12; // scoreTaps' default window

/**
 * Taps (audio clock) against a groove that started at `startsAt`, moved back by this device's offset. Taps along the
 * count-in are not scored: only those from the window before bar 2 on.
 */
export function scoreTake(q: TapBeatQuestion, tapsSec: number[], startsAt: number, offsetMs: number): string {
  const from = startsAt + (BEATS * 60) / q.bpm - WINDOW_S + offsetMs / 1000;
  return tapAnswer(scoreTaps(tapsSec.filter((t) => t >= from), q.targets.map((t) => startsAt + t), offsetMs), q.targets.length);
}

/**
 * A steady lean past the scoring window (a device's delay changed, or calibrated wrong): with a window of almost half a
 * beat, 80% of the targets hit, their median over 120 ms off and tight around it (median absolute deviation within
 * 60 ms, so a drifting tapper isn't called steady), in ms (late positive). Null otherwise.
 */
export function takeLean(q: TapBeatQuestion, tapsSec: number[], startsAt: number, offsetMs: number): number | null {
  const window = (0.45 * 60) / q.bpm;
  const from = startsAt + (BEATS * 60) / q.bpm - window + offsetMs / 1000;
  const s = scoreTaps(tapsSec.filter((t) => t >= from), q.targets.map((t) => startsAt + t), offsetMs, window * 1000);
  const m = s.medianErrorMs;
  if (m === null || s.hits < TAP_PASS.hits * q.targets.length || Math.abs(m) <= WINDOW_S * 1000) return null;
  return median(s.errorsMs.map((e) => Math.abs(e - m)))! <= TAP_PASS.medianMs ? Math.round(m) : null;
}

export const TAP_PASS = { hits: 0.8, medianMs: 60 } as const;
/** Extra taps allowed: 15% of the targets, at least one. */
export const extraAllowed = (targets: number) => Math.max(1, Math.floor(0.15 * targets));

/** Right when 80% of the targets were hit, with few extra taps (`extraAllowed`) and the median within 60 ms. */
export function gradeTap(q: TapBeatQuestion, answer: string): boolean {
  const a = parseTapAnswer(answer);
  return !!a && a.targets === q.targets.length && a.targets > 0 && a.hits / a.targets >= TAP_PASS.hits && a.extra <= extraAllowed(a.targets)
    && a.medianMs !== null && Math.abs(a.medianMs) <= TAP_PASS.medianMs;
}
