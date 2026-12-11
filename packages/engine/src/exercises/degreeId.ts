// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import type { NoteEvent } from '../events';
import type { BaseQuestion } from './kinds';
import { createRng } from '../rng';
import { KEYS, cadence, degreeToMidi, tonicMidiInRange, type Degree, type Key, type Mode } from '../theory';

export type Timbre = 'piano' | 'synth' | 'organ' | 'pluck';
/**
 * `voice: 'bass'` plays the note low, under the cadence (default 'melody'); no `mode` is major. `skill`: the template is
 * an ability of its own (home or fifth), every answer counting for it rather than for the degree skills.
 */
export type DegreeIdParams = { mode?: Mode; degrees: Degree[]; timbres: Timbre[]; register: [number, number]; voice?: 'melody' | 'bass'; skill?: string };
// 2: the voice-led cadence (1: root-position block chords); key, prompt and answer unchanged (test/fixtures/degree-id-v2.json).
export const DEGREE_ID_GENERATOR_VERSION = 2;
export interface DegreeIdQuestion extends BaseQuestion {
  kind: 'degree-id'; params: DegreeIdParams & { skillOf?: Record<string, string> };
  key: Key; tonicMidi: number; timbre: Timbre;
  choices: Degree[]; answer: Degree;
}

const ORDER: Degree[] = ['1', '2', '3', '4', '5', '6', '7'];
const isBass = (params: DegreeIdParams) => params.voice === 'bass';
export const degreeSkill = (params: DegreeIdParams, d: Degree) => `${isBass(params) ? 'bass' : 'degree'}.${d}.${params.mode ?? 'major'}`;
// Mastery's built-in wrong-answer rule only knows `degree.<d>.major`; the others log theirs as `skillOf`.
const needsSkillOf = (params: DegreeIdParams) => isBass(params) || (params.mode ?? 'major') !== 'major';

/** Bass home: the key's tonic in MIDI 40–51 (E2–E♭3), at or above the cadence's bass and at or below its chords. */
export const BASS_HOME = [40, 51] as const;
export const bassHome = (tonicMidi: number) => BASS_HOME[0] + ((((tonicMidi - BASS_HOME[0]) % 12) + 12) % 12);

/** The tonic the prompt and its resolution sound from: the bass home for the bass, else the question's tonic. */
export function promptTonic(q: Pick<DegreeIdQuestion, 'params' | 'tonicMidi'>): number {
  return isBass(q.params) ? bassHome(q.tonicMidi) : q.tonicMidi;
}

export function generateDegreeId(templateId: string, params: DegreeIdParams, seed: number): DegreeIdQuestion {
  const rng = createRng(seed);
  const key = rng.pick(KEYS[params.mode ?? 'major']);
  const timbre = rng.pick(params.timbres);
  const answer = rng.pick(params.degrees);
  const tonicMidi = tonicMidiInRange(key, params.register[0], params.register[1]);
  const context = cadence(key, tonicMidi);
  const contextEnd = Math.max(...context.map((e) => e.time + e.duration));
  // Bass and non-major: a wrong answer also counts against the chosen degree's skill (see `counts`); major melody has its own rule there.
  return {
    kind: 'degree-id', templateId, generatorVersion: DEGREE_ID_GENERATOR_VERSION, seed,
    params: needsSkillOf(params) && !params.skill ? { ...params, skillOf: Object.fromEntries(params.degrees.map((d) => [d, degreeSkill(params, d)])) } : params,
    key, tonicMidi, timbre,
    context,
    prompt: [{ midi: degreeToMidi(key, answer, promptTonic({ params, tonicMidi })), time: contextEnd + 0.4, duration: 1.0, velocity: 0.8 }],
    choices: [...params.degrees].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)),
    answer,
    skillIds: [params.skill ?? degreeSkill(params, answer)],
  };
}

/** `degree` resolving home: 2–4 walk down, 5–7 climb up; 5 falls straight to 1 where 6 and 7 aren't among the choices (not taught yet). */
export function resolution(q: DegreeIdQuestion, degree: Degree): NoteEvent[] {
  const i = ORDER.indexOf(degree);
  const tonic = promptTonic(q);
  const midis = i === 0 ? [tonic]
    : i === 4 && !q.choices.includes('6') && !q.choices.includes('7') ? [degreeToMidi(q.key, '5', tonic), tonic]
    : i <= 3 ? ORDER.slice(0, i + 1).reverse().map((d) => degreeToMidi(q.key, d, tonic))
    : [...ORDER.slice(i), '1' as Degree].map((d, n) => degreeToMidi(q.key, d, tonic) + (n === ORDER.length - i ? 12 : 0));
  return midis.map((midi, n) => ({ midi, time: n * 0.35, duration: n === midis.length - 1 ? 1.0 : 0.35, velocity: 0.8 }));
}

export const gradeChoice = (q: DegreeIdQuestion, choice: Degree): boolean => choice === q.answer;
