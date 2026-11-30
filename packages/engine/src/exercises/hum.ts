// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import type { Degree, Key, Mode } from '../theory';
import { generateDegreeId, type Timbre } from './degreeId';
import type { BaseQuestion } from './kinds';
import { PC_NAMES } from './noteName';

/** `anchor`: hum the learner's anchor note (`anchorMidi`, filled in from their setting when the question is built). */
export type HumParams =
  | { degrees: Degree[]; register: [number, number]; timbres: Timbre[]; mode?: Mode }
  | { anchor: true; anchorMidi?: number };
// 2: the voice-led cadence (1: root-position block chords); otherwise unchanged.
export const HUM_GENERATOR_VERSION = 2;
export const SELF_GRADES = ['nailed', 'close', 'missed'] as const;
/** A4, the tuning note: the anchor until the learner picks one. */
export const DEFAULT_ANCHOR_MIDI = 69;
/**
 * The cadence, then the learner hums `answer`; `prompt` (the target) plays only on Reveal.
 * An anchor hum has no cadence and no key: the target is the anchor itself, and `answer` its pitch-class name.
 */
export interface HumQuestion extends BaseQuestion {
  kind: 'hum'; params: HumParams; key: Key | null; tonicMidi: number | null; timbre: Timbre; answer: string;
}

// The same draws as a melody degree-id question (key, timbre, degree), so staging regenerates it on piano.
export function generateHum(templateId: string, params: HumParams, seed: number): HumQuestion {
  if ('anchor' in params) {
    const midi = params.anchorMidi ?? DEFAULT_ANCHOR_MIDI;
    return {
      kind: 'hum', templateId, generatorVersion: HUM_GENERATOR_VERSION, seed, params,
      key: null, tonicMidi: null, timbre: 'piano', context: [],
      prompt: [{ midi, time: 0, duration: 1.5, velocity: 0.8 }],
      answer: PC_NAMES[midi % 12]!, skillIds: ['anchor.recall'],
    };
  }
  const { key, tonicMidi, timbre, context, prompt, answer, skillIds } = generateDegreeId(templateId, params, seed);
  return { kind: 'hum', templateId, generatorVersion: HUM_GENERATOR_VERSION, seed, params, key, tonicMidi, timbre, context, prompt, answer, skillIds };
}
