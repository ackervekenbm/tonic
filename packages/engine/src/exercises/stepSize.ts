// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { createRng } from '../rng';
import type { PitchClass } from '../theory';
import type { Timbre } from './degreeId';
import type { BaseQuestion } from './kinds';

export type StepSizeParams = { register: [number, number]; timbres: Timbre[] };
export const STEP_SIZE_GENERATOR_VERSION = 1;
// Logged with each attempt: a wrong answer also counts against the chosen step's skill (see `counts`).
const SKILL_OF = { half: 'step.half', whole: 'step.whole' };
export interface StepSizeQuestion extends BaseQuestion {
  kind: 'step-size'; params: StepSizeParams & { skillOf: typeof SKILL_OF }; timbre: Timbre; tonicMidi: null; answer: 'half' | 'whole';
}

/** Two neighbouring notes, a half (1) or whole (2) step apart, up or down. */
export function generateStepSize(templateId: string, params: StepSizeParams, seed: number): StepSizeQuestion {
  const rng = createRng(seed);
  const timbre = rng.pick(params.timbres); // one draw, so a piano-staged question keeps its notes
  const answer = rng.pick(['half', 'whole'] as const);
  const size = (answer === 'half' ? 1 : 2) * rng.pick([1, -1]);
  const [lo, hi] = params.register;
  const first = rng.int(Math.max(lo, lo - size), Math.min(hi, hi - size));
  return {
    kind: 'step-size', templateId, generatorVersion: STEP_SIZE_GENERATOR_VERSION, seed, params: { ...params, skillOf: SKILL_OF },
    key: { tonic: (first % 12) as PitchClass, mode: 'major' }, tonicMidi: null, timbre,
    context: [],
    prompt: [
      { midi: first, time: 0, duration: 0.8, velocity: 0.8 },
      { midi: first + size, time: 0.9, duration: 1.0, velocity: 0.8 },
    ],
    skillIds: [`step.${answer}`],
    answer,
  };
}
