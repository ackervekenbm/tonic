// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { createRng } from '../rng';
import { KEYS, ROMANS, cadence, romanLabel, tonicMidiInRange, triad, type Key, type Mode, type Roman } from '../theory';
import type { Timbre } from './degreeId';
import type { BaseQuestion } from './kinds';

/** `mode`: the key and cadence the chord is heard in (none: major). */
export type ChordIdParams = { chords: Roman[]; mode?: Mode; register: [number, number]; timbres: Timbre[] };
// 2: the voice-led cadence (1: root-position block chords); otherwise unchanged.
export const CHORD_ID_GENERATOR_VERSION = 2;
/**
 * Skill ids are slugs: the numeral lower-cased, a flat as b, ° dropped (`chord.iv.major`, `chord.bvii.major`,
 * `chord.vii.major` for vii°). i and iv are always minor; where the mode's own I or IV is major they would share its
 * slug, so they get `-minor` (`chord.iv-minor.major`). In minor and Dorian, I and i sound the same and share one id.
 */
export function chordSkill(c: Roman, mode: Mode = 'major'): string {
  const upper = c.toUpperCase() as Roman;
  const twin = (c === 'i' || c === 'iv') && romanLabel(upper, mode) === upper;
  return `chord.${c.toLowerCase().replace('°', '')}${twin ? '-minor' : ''}.${mode}`;
}
export interface ChordIdQuestion extends BaseQuestion {
  kind: 'chord-id'; params: ChordIdParams & { skillOf: Record<string, string> };
  key: Key; tonicMidi: number; timbre: Timbre; choices: Roman[]; answer: Roman;
}

/** The mode's cadence, then one chord (`triad`) as the prompt. */
export function generateChordId(templateId: string, params: ChordIdParams, seed: number): ChordIdQuestion {
  const rng = createRng(seed);
  const mode = params.mode ?? 'major';
  const key = rng.pick(KEYS[mode]);
  const timbre = rng.pick(params.timbres); // one draw, so a piano-staged question keeps its chord
  const answer = rng.pick(params.chords);
  const tonicMidi = tonicMidiInRange(key, params.register[0], params.register[1]);
  const context = cadence(key, tonicMidi);
  const contextEnd = Math.max(...context.map((e) => e.time + e.duration));
  return {
    kind: 'chord-id', templateId, generatorVersion: CHORD_ID_GENERATOR_VERSION, seed,
    // A wrong answer also counts against the chosen chord's skill (see `counts`).
    params: { ...params, skillOf: Object.fromEntries(params.chords.map((c) => [c, chordSkill(c, mode)])) },
    key, tonicMidi, timbre,
    context,
    prompt: triad(key, answer, tonicMidi).map((midi) => ({ midi, time: contextEnd + 0.4, duration: 1.2, velocity: 0.8 })),
    choices: ROMANS.filter((r) => params.chords.includes(r)),
    skillIds: [chordSkill(answer, mode)],
    answer,
  };
}
