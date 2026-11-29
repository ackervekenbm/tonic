// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { createRng } from '../rng';
import { KEYS, cadence, degreeToMidi, tonicMidiInRange, type Degree, type Key, type Mode } from '../theory';
import type { Timbre } from './degreeId';
import type { BaseQuestion } from './kinds';

export type MelodySkill = 'melody.short' | 'melody.medium' | 'melody.long' | 'melody.pentatonic' | 'melody.pentatonic.minor';
/**
 * `length`: [min, max] notes; `maxLeap`: the largest move in scale steps (degree numbers, one octave above the tonic);
 * `start: 'tonic'` begins on 1; `mode` (default major) picks the keys and what each degree means. The content schema checks that every degree is reachable within `maxLeap`.
 */
export type DictationParams = {
  length: [number, number]; degrees: Degree[]; start: 'tonic' | 'any'; maxLeap: number;
  register: [number, number]; timbres: Timbre[]; skill: MelodySkill; mode?: Mode;
};
export const DICTATION_GENERATOR_VERSION = 1;
export const NOTE_GAP = 0.5;
export const NOTE_LENGTH = 0.45;
/** A phrase after the cadence; `answer` is its degrees joined by `-` ("1-3-2-1"). */
export interface DictationQuestion extends BaseQuestion {
  kind: 'dictation'; params: DictationParams; key: Key; tonicMidi: number; timbre: Timbre;
  notes: Degree[]; choices: Degree[];
}

const ORDER: Degree[] = ['1', '2', '3', '4', '5', '6', '7'];
/** Phrases this long or shorter end on 1. */
export const ENDS_HOME_UP_TO = 5;

/** Moves (each ≤ maxLeap, through the allowed degrees) from each degree to 1; unreachable degrees are left out. */
function hopsToHome(degrees: Degree[], maxLeap: number): Map<Degree, number> {
  const hops = new Map<Degree, number>();
  if (!degrees.includes('1')) return hops;
  hops.set('1', 0);
  for (let frontier: Degree[] = ['1']; frontier.length; ) {
    const next = degrees.filter((d) => !hops.has(d) && frontier.some((f) => Math.abs(Number(d) - Number(f)) <= maxLeap));
    next.forEach((d) => hops.set(d, hops.get(frontier[0]!)! + 1));
    frontier = next;
  }
  return hops;
}

export function generateDictation(templateId: string, params: DictationParams, seed: number): DictationQuestion {
  const rng = createRng(seed);
  const key = rng.pick(KEYS[params.mode ?? 'major']);
  const timbre = rng.pick(params.timbres); // one draw, so a piano-staged question keeps its phrase
  const n = rng.int(params.length[0], params.length[1]);
  const choices = ORDER.filter((d) => params.degrees.includes(d));
  const endsHome = n <= ENDS_HOME_UP_TO;
  const hops = hopsToHome(choices, params.maxLeap);
  const notes: Degree[] = [];
  for (let i = 0; i < n; i++) {
    const left = n - 1 - i; // moves after this note
    const prev = notes[i - 1];
    // Repeats are allowed (a leap of 0), so with the schema's gap rule a candidate always exists; ending home keeps 1 in reach.
    const options = i === 0 && params.start === 'tonic' ? (['1'] as Degree[])
      : choices.filter((d) => (prev === undefined || Math.abs(Number(d) - Number(prev)) <= params.maxLeap) && (!endsHome || (hops.get(d) ?? Infinity) <= left));
    notes.push(rng.pick(options));
  }
  const tonicMidi = tonicMidiInRange(key, params.register[0], params.register[1]);
  const context = cadence(key, tonicMidi);
  const start = Math.max(...context.map((e) => e.time + e.duration)) + 0.4;
  return {
    kind: 'dictation', templateId, generatorVersion: DICTATION_GENERATOR_VERSION, seed, params,
    key, tonicMidi, timbre, context,
    prompt: phrase(key, tonicMidi, notes, start),
    notes, choices,
    answer: notes.join('-'),
    skillIds: [params.skill],
  };
}

/** Degrees as notes 0.5 s apart from `start`, in the octave above the tonic. */
export const phrase = (key: Key, tonicMidi: number, degrees: Degree[], start = 0) =>
  degrees.map((d, i) => ({ midi: degreeToMidi(key, d, tonicMidi), time: start + i * NOTE_GAP, duration: NOTE_LENGTH, velocity: 0.8 }));

/** Per-note correctness of an answer ("1-3-2-1"), for feedback; missing notes are wrong. */
export const compare = (q: Pick<DictationQuestion, 'notes'>, answer: string): boolean[] => {
  const mine = answer.split('-');
  return q.notes.map((d, i) => mine[i] === d);
};
