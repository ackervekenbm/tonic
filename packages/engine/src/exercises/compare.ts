// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { createRng } from '../rng';
import type { PitchClass } from '../theory';
import type { Timbre } from './degreeId';
import type { BaseQuestion } from './kinds';

/** `intervals`: the semitone range between the two notes; both notes stay in `register`. */
export type CompareParams = { intervals: [number, number]; register: [number, number]; timbres: Timbre[] };
export const COMPARE_GENERATOR_VERSION = 1;
export interface CompareQuestion extends BaseQuestion {
  kind: 'compare'; params: CompareParams; timbre: Timbre; tonicMidi: null; answer: 'higher' | 'lower';
}

/** Two notes 0.9 s apart, no cadence. `key` is the first note's pitch class, only so key diversity counts. */
export function generateCompare(templateId: string, params: CompareParams, seed: number): CompareQuestion {
  const rng = createRng(seed);
  const timbre = rng.pick(params.timbres); // one draw, so a piano-staged question keeps its notes
  const size = rng.int(params.intervals[0], params.intervals[1]);
  const answer = rng.pick(['higher', 'lower'] as const);
  const [lo, hi] = params.register;
  const first = answer === 'higher' ? rng.int(lo, hi - size) : rng.int(lo + size, hi);
  const second = answer === 'higher' ? first + size : first - size;
  return {
    kind: 'compare', templateId, generatorVersion: COMPARE_GENERATOR_VERSION, seed, params,
    key: { tonic: (first % 12) as PitchClass, mode: 'major' }, tonicMidi: null, timbre,
    context: [],
    prompt: [
      { midi: first, time: 0, duration: 0.8, velocity: 0.8 },
      { midi: second, time: 0.9, duration: 1.0, velocity: 0.8 },
    ],
    skillIds: ['pitch.direction'],
    answer,
  };
}
