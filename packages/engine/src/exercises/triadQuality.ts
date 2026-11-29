// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import type { NoteEvent } from '../events';
import { createRng } from '../rng';
import { QUALITIES, QUALITY_INTERVALS, type PitchClass, type Quality } from '../theory';
import type { Timbre } from './degreeId';
import type { BaseQuestion } from './kinds';

export type TriadQualityParams = { qualities: Quality[]; register: [number, number]; timbres: Timbre[] };
export const TRIAD_QUALITY_GENERATOR_VERSION = 1;
export const triadSkill = (q: Quality) => `triad.${q}`;
/** No key: `key` only records the root's pitch class (for the mastery spread), `tonicMidi` is null (no Play tonic). */
export interface TriadQualityQuestion extends BaseQuestion {
  kind: 'triad-quality'; params: TriadQualityParams & { skillOf: Record<string, string> };
  tonicMidi: null; timbre: Timbre; root: number; choices: Quality[]; answer: Quality;
}

/** The triad on `root` as the cadence voices it (bass an octave below, root, third, fifth): root, third and fifth one by one, 0.4 s apart, then all held 1.2 s. */
export function triadNotes(root: number, quality: Quality): NoteEvent[] {
  const [third, fifth] = QUALITY_INTERVALS[quality];
  const upper = [root, root + third, root + fifth];
  return [
    ...upper.map((midi, i) => ({ midi, time: i * 0.4, duration: 0.38, velocity: 0.8 })),
    ...[root - 12, ...upper].map((midi) => ({ midi, time: 1.3, duration: 1.2, velocity: 0.8 })),
  ];
}

/** One root-position triad from a random root in the register (its fifth too), no key context; the answer is its quality. */
export function generateTriadQuality(templateId: string, params: TriadQualityParams, seed: number): TriadQualityQuestion {
  const rng = createRng(seed);
  const timbre = rng.pick(params.timbres); // one draw, so a piano-staged question keeps its triad
  const answer = rng.pick(params.qualities);
  const root = rng.int(params.register[0], params.register[1] - 8);
  return {
    kind: 'triad-quality', templateId, generatorVersion: TRIAD_QUALITY_GENERATOR_VERSION, seed,
    // A wrong answer also counts against the chosen quality's skill (see `counts`).
    params: { ...params, skillOf: Object.fromEntries(params.qualities.map((x) => [x, triadSkill(x)])) },
    key: { tonic: (root % 12) as PitchClass, mode: 'major' }, tonicMidi: null, timbre, root,
    context: [],
    prompt: triadNotes(root, answer),
    choices: QUALITIES.filter((x) => params.qualities.includes(x)),
    skillIds: [triadSkill(answer)],
    answer,
  };
}
