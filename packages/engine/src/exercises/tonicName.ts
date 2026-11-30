// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { createRng } from '../rng';
import { MAJOR_KEYS, cadence, tonicMidiInRange, type Key } from '../theory';
import type { Timbre } from './degreeId';
import type { BaseQuestion } from './kinds';
import { PC_NAMES } from './noteName';

/** `anchorMidi`: the learner's anchor, filled in when the question is built (feedback and explanation measure from it). */
export type TonicNameParams = { timbres: Timbre[]; register: [number, number]; anchorMidi?: number };
// 2: the voice-led cadence (1: root-position block chords); otherwise unchanged.
export const TONIC_NAME_GENERATOR_VERSION = 2;
export interface TonicNameQuestion extends BaseQuestion {
  kind: 'tonic-name'; params: TonicNameParams; key: Key; tonicMidi: number; timbre: Timbre;
}

/** Half steps from the anchor to the nearest note of pitch class `pc`: up to six above, else below (−5…+6). */
export function fromAnchor(pc: number, anchorMidi: number): number {
  const up = (((pc - anchorMidi) % 12) + 12) % 12;
  return up <= 6 ? up : up - 12;
}

/** A cadence in a random major key, then home once; the answer is home's pitch-class name ('C', 'C#/Db', …). */
export function generateTonicName(templateId: string, params: TonicNameParams, seed: number): TonicNameQuestion {
  const rng = createRng(seed);
  // Timbre first, in one draw, so staging regenerates the same question on piano.
  const timbre = rng.pick(params.timbres);
  const key = rng.pick(MAJOR_KEYS);
  const tonicMidi = tonicMidiInRange(key, params.register[0], params.register[1]);
  const context = cadence(key, tonicMidi);
  const contextEnd = Math.max(...context.map((e) => e.time + e.duration));
  return {
    kind: 'tonic-name', templateId, generatorVersion: TONIC_NAME_GENERATOR_VERSION, seed, params,
    key, tonicMidi, timbre, context,
    prompt: [{ midi: tonicMidi, time: contextEnd + 0.4, duration: 1.0, velocity: 0.8 }],
    answer: PC_NAMES[key.tonic]!,
    skillIds: ['anchor.tonic-name'],
  };
}
