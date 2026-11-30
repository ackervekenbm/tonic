// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { createRng, type Rng } from '../rng';
import { KEYS, MODE_OFFSETS, cadence, degreeToMidi, tonicMidiInRange, type Degree, type Key, type Mode } from '../theory';
import type { Timbre } from './degreeId';
import type { BaseQuestion } from './kinds';

export type MelodySkill = 'melody.short' | 'melody.medium' | 'melody.long' | 'melody.pentatonic' | 'melody.pentatonic.minor';
/**
 * `length`: [min, max] notes; `maxLeap`: the largest move in scale steps (7 → the high 1 is one step);
 * `start: 'tonic'` begins on 1; `mode` (default major) picks the keys and what each degree means. The content schema checks that every degree is reachable within `maxLeap`.
 */
export type DictationParams = {
  length: [number, number]; degrees: Degree[]; start: 'tonic' | 'any'; maxLeap: number;
  register: [number, number]; timbres: Timbre[]; skill: MelodySkill; mode?: Mode;
};
// 5: no tritone leaps below melody.long. 4: endings mostly by step, leaps of a fourth or more stepping back, tendency tones seldom leaping away. 3: the voice-led cadence, phrases unchanged. 2: a weighted walk from the 5 below home to the 3 above the high 1 (1: a uniform walk in the octave above home).
export const DICTATION_GENERATOR_VERSION = 5;
export const NOTE_GAP = 0.5;
export const NOTE_LENGTH = 0.45;
/** A phrase after the cadence; `answer` is its degrees joined by `-` ("1-3-2-1"), whatever octave each sounds in. */
export interface DictationQuestion extends BaseQuestion {
  kind: 'dictation'; params: DictationParams; key: Key; tonicMidi: number; timbre: Timbre;
  notes: Degree[]; choices: Degree[];
}

const ORDER: Degree[] = ['1', '2', '3', '4', '5', '6', '7'];
/** Phrases this long or shorter end on 1, and templates no longer than this never repeat a note right away. */
export const ENDS_HOME_UP_TO = 5;
/** Scale positions a phrase may use: 0 is home, 7 the high 1; from the 5 below home (−3) to the 3 above the high 1 (9). */
export const PHRASE_RANGE = [-3, 9] as const;
export const degreeAt = (p: number) => ORDER[((p % 7) + 7) % 7]!;
const STABLE: Degree[] = ['1', '3', '5'];
// Tendency tones and the step they lean to: 7 up to 1 (only as a leading tone, a half step under home), 4 down to 3.
const TENDS: Partial<Record<Degree, 1 | -1>> = { '7': 1, '4': -1 };
const MAX_TRIES = 50;
const SHORT_REDRAW = 0.4;

/** One weighted walk over scale positions, or null when it breaks a phrase rule (the caller draws again). */
function walk(rng: Rng, params: DictationParams, choices: Degree[], n: number, strict: boolean): number[] | null {
  const allowed: number[] = [];
  for (let p = PHRASE_RANGE[0]; p <= PHRASE_RANGE[1]; p++) if (choices.includes(degreeAt(p))) allowed.push(p);
  // The last note: 1 up to ENDS_HOME_UP_TO notes; longer phrases end on 1 (60%), else on 3 or 5, as the degrees allow.
  const others = STABLE.filter((d) => d !== '1' && choices.includes(d));
  const r = rng.next();
  const end: Degree | null = n <= ENDS_HOME_UP_TO || (choices.includes('1') && (r < 0.6 || !others.length)) ? '1'
    : others.length ? rng.pick(others) : null;
  const leading = MODE_OFFSETS[params.mode ?? 'major'][6] === 11;
  const first = params.start === 'tonic' ? [0] : allowed.filter((p) => p < 7);
  // can[k]: positions from which the phrase can still reach its ending in exactly k moves.
  // Below melody.long, no tritone leap (4 to 7 and back in major, 2 to ♭6 in minor): too hard to hear yet.
  const offsets = MODE_OFFSETS[params.mode ?? 'major'];
  const semis = (p: number) => offsets[((p % 7) + 7) % 7]! + 12 * Math.floor(p / 7);
  const tritone = (a: number, b: number) => params.skill !== 'melody.long' && Math.abs(semis(a) - semis(b)) === 6;
  const reach = (repeats: boolean) => {
    const moves = (from: number) => allowed.filter((p) => Math.abs(p - from) <= params.maxLeap && (repeats || p !== from) && !tritone(from, p));
    const can: Set<number>[] = [new Set(allowed.filter((p) => end === null || degreeAt(p) === end))];
    for (let k = 1; k < n; k++) can.push(new Set(allowed.filter((p) => moves(p).some((q) => can[k - 1]!.has(q)))));
    return { moves, can };
  };
  // Short templates never repeat a note right away, unless their degrees and leaps leave no other phrase.
  let { moves, can } = reach(params.length[1] > ENDS_HOME_UP_TO);
  if (!first.some((p) => can[n - 1]!.has(p))) ({ moves, can } = reach(true));
  // Positions a step from an ending (in the template's own scale: 6 to 1 in pentatonic), so the last note mostly comes by step.
  const nearEnd = new Set([...can[0]!].flatMap((p) => [allowed[allowed.indexOf(p) - 1], allowed[allowed.indexOf(p) + 1]]));
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const prev = out[i - 1];
    // After a leap of a fourth or more, its direction: the next note mostly steps back.
    const leapt = prev !== undefined && i >= 2 && Math.abs(prev - out[i - 2]!) >= 3 ? Math.sign(prev - out[i - 2]!) : 0;
    const cands = (prev === undefined ? first : moves(prev)).filter((p) => can[n - 1 - i]!.has(p));
    if (!cands.length) return null;
    const weights = cands.map((p) => {
      if (prev === undefined) return STABLE.includes(degreeAt(p)) ? 2 : 1;
      const d = Math.abs(p - prev);
      const lean = degreeAt(prev) === '7' && !leading ? 0 : TENDS[degreeAt(prev)] ?? 0;
      const resolves = lean !== 0 && p === prev + lean;
      let w = resolves ? 12 // the tendency resolves
        : d === 0 ? 0.2 : d === 1 ? 3 : STABLE.includes(degreeAt(p)) ? 1.2 : 0.4; // leaps lean to 1, 3 and 5
      if (lean && d > 1 && Math.sign(p - prev) !== lean) w *= 0.3; // a tendency tone seldom leaps away (4 up to the high 1)
      if (leapt && !resolves) w *= p === allowed[allowed.indexOf(prev) - leapt] ? 2 : 0.6; // a step back, in the template's own scale
      // Long phrases lean toward a step to the ending, not onto it; short ones keep their variety (only the redraw below).
      if (i === n - 2 && n > ENDS_HOME_UP_TO && !nearEnd.has(p)) w *= can[0]!.has(p) ? 0.05 : 0.3;
      // Seldom straight back (no 5-6-5-6), but a tendency may resolve once after a neighbour note (1-7-1), never rocking.
      return p === out[i - 2] && (!resolves || prev === out[i - 3]) ? w / 4 : w;
    });
    let x = rng.next() * weights.reduce((a, b) => a + b, 0);
    out.push(cands.find((_, j) => (x -= weights[j]!) < 0) ?? cands.at(-1)!);
  }
  const degrees = new Set(out.map(degreeAt));
  if (!strict) return out;
  // Most endings come by step: a phrase that leaps to its last note is often drawn again (less often when short, so
  // four- and five-note phrases don't all end 2-1 or 7-1).
  if (n > 1 && !nearEnd.has(out.at(-2)!) && rng.next() < (n > ENDS_HOME_UP_TO ? 0.75 : SHORT_REDRAW)) return null;
  if (degrees.size === 1) return null;
  // A small set (three degrees or fewer, as 1, 3 and 5) is heard whole whenever the phrase has room.
  if (choices.length <= 3 && n > choices.length && degrees.size < choices.length) return null;
  return out;
}

export function generateDictation(templateId: string, params: DictationParams, seed: number): DictationQuestion {
  const rng = createRng(seed);
  const key = rng.pick(KEYS[params.mode ?? 'major']);
  const timbre = rng.pick(params.timbres); // one draw, so a piano-staged question keeps its phrase
  const n = rng.int(params.length[0], params.length[1]);
  const choices = ORDER.filter((d) => params.degrees.includes(d));
  let positions: number[] | null = null;
  // The last try keeps the walk's rules but drops the phrase rules, for degree sets too small to meet them.
  for (let i = 0; i < MAX_TRIES && !positions; i++) positions = walk(rng, params, choices, n, i < MAX_TRIES - 1);
  if (!positions) throw new Error(`dictation ${templateId}: no phrase of ${n} notes`);
  const notes = positions.map(degreeAt);
  const tonicMidi = tonicMidiInRange(key, params.register[0], params.register[1]);
  const context = cadence(key, tonicMidi);
  const start = Math.max(...context.map((e) => e.time + e.duration)) + 0.4;
  return {
    kind: 'dictation', templateId, generatorVersion: DICTATION_GENERATOR_VERSION, seed, params,
    key, tonicMidi, timbre, context,
    prompt: phrase(key, tonicMidi, notes, start).map((e, i) => ({ ...e, midi: e.midi + 12 * Math.floor(positions[i]! / 7) })),
    notes, choices,
    answer: notes.join('-'),
    skillIds: [params.skill],
  };
}

/** Degrees as notes 0.5 s apart from `start`, in the octave above the tonic (lesson examples, Find notes). */
export const phrase = (key: Key, tonicMidi: number, degrees: Degree[], start = 0) =>
  degrees.map((d, i) => ({ midi: degreeToMidi(key, d, tonicMidi), time: start + i * NOTE_GAP, duration: NOTE_LENGTH, velocity: 0.8 }));

/** The octave of the phrase's note `i` from home's: −1 below it (the low 5), 1 above it (the high 1), else 0. */
export const noteOctave = (q: Pick<DictationQuestion, 'prompt' | 'tonicMidi'>, i: number) => Math.floor((q.prompt[i]!.midi - q.tonicMidi) / 12);

/** A written phrase ("1-3-2") from time 0, each degree in the octave nearest the phrase note it lines up with (`align`). */
export const phraseOf = (q: Pick<DictationQuestion, 'key' | 'tonicMidi' | 'prompt' | 'notes'>, answer: string) => {
  // Each written note's phrase note; an extra one takes the last one before it.
  const at: number[] = [];
  for (const a of align(q, answer)) if (a.mine !== null) at[a.mine] = a.it ?? at[a.mine - 1] ?? 0;
  return phrase(q.key, q.tonicMidi, answer.split('-') as Degree[]).map((e, i) => {
    const near = q.prompt[at[i]!]?.midi ?? e.midi;
    return { ...e, midi: e.midi + 12 * Math.round((near - e.midi) / 12) };
  });
};

/** A written note (`mine`, its place in the answer) against a phrase note (`it`, its place in `notes`); null: an extra or a missed note. */
export type Aligned = { mine: number; it: number | null } | { mine: null; it: number };

/**
 * The answer lined up with the phrase in order, by the fewest wrong, missing and extra notes (edit distance), a wrong
 * note preferred to a missing plus an extra one: so one missed note doesn't put every later note out of place.
 * Only when lining up pays: it must save at least one wrong note per note it calls missed or extra (a missed note plus
 * the extra one that pads a full answer must save two), else the notes are compared place by place. So a shifted guess
 * (1234567 for 4312345) isn't "5 of 7 right", nor 1-5-3-5-1 for 1-3-5-3-1 a missed and an extra note.
 */
export function align(q: Pick<DictationQuestion, 'notes'>, answer: string): Aligned[] {
  const mine = answer.split('-'), its = q.notes, n = its.length, m = mine.length;
  // cost[i][j]: the first i phrase notes against the first j written ones.
  const cost = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => (i ? (j ? 0 : i) : j)));
  for (let i = 1; i <= n; i++)
    for (let j = 1; j <= m; j++)
      cost[i]![j] = Math.min(cost[i - 1]![j - 1]! + (its[i - 1] === mine[j - 1] ? 0 : 1), cost[i - 1]![j]! + 1, cost[i]![j - 1]! + 1);
  const out: Aligned[] = [];
  for (let i = n, j = m; i || j; ) {
    if (i && j && cost[i]![j] === cost[i - 1]![j - 1]! + (its[i - 1] === mine[j - 1] ? 0 : 1)) out.push({ mine: --j, it: --i });
    else if (j && cost[i]![j] === cost[i]![j - 1]! + 1) out.push({ mine: --j, it: null });
    else out.push({ mine: null, it: --i });
  }
  // By place: each written note against the phrase note at its place, the rest missed or extra.
  const plain: Aligned[] = Array.from({ length: Math.max(n, m) }, (_, i) => (i < m ? { mine: i, it: i < n ? i : null } : { mine: null, it: i }));
  const wrong = (as: Aligned[], indel: number) => as.reduce((e, a) => e + (a.mine === null || a.it === null ? indel : mine[a.mine] === its[a.it] ? 0 : 1), 0);
  return wrong(out, 2) <= wrong(plain, 1) ? out.reverse() : plain;
}

/** Each written note of an answer ("1-3-2-1") right or wrong, lined up with the phrase (`align`), for feedback. */
export const compare = (q: Pick<DictationQuestion, 'notes'>, answer: string): boolean[] => {
  const mine = answer.split('-');
  const right = mine.map(() => false);
  for (const a of align(q, answer)) if (a.mine !== null && a.it !== null) right[a.mine] = mine[a.mine] === q.notes[a.it];
  return right;
};
