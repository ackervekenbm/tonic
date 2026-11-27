import type { NoteEvent } from '../events';
import type { BaseQuestion } from './kinds';
import { createRng } from '../rng';
import { MAJOR_KEYS, cadence, degreeToMidi, tonicMidiInRange, type Degree, type Key } from '../theory';

export type Timbre = 'piano' | 'synth' | 'organ' | 'pluck';
/** `voice: 'bass'` plays the note low, under the cadence (default 'melody'). */
export type DegreeIdParams = { mode: 'major'; degrees: Degree[]; timbres: Timbre[]; register: [number, number]; voice?: 'melody' | 'bass' };
// Stays 1: without `voice` the output is unchanged (test/fixtures/degree-id-v1.json).
export const DEGREE_ID_GENERATOR_VERSION = 1;
export interface DegreeIdQuestion extends BaseQuestion {
  kind: 'degree-id'; params: DegreeIdParams & { skillOf?: Record<string, string> };
  key: Key; tonicMidi: number; timbre: Timbre;
  choices: Degree[]; answer: Degree;
}

const ORDER: Degree[] = ['1', '2', '3', '4', '5', '6', '7'];
const isBass = (params: DegreeIdParams) => params.voice === 'bass';
export const degreeSkill = (params: DegreeIdParams, d: Degree) => (isBass(params) ? `bass.${d}.major` : `degree.${d}.major`);

/** The tonic the prompt and its resolution sound from: for the bass an octave below, kept with its octave above in [28, 55]. */
export function promptTonic(q: Pick<DegreeIdQuestion, 'params' | 'tonicMidi'>): number {
  if (!isBass(q.params)) return q.tonicMidi;
  let t = q.tonicMidi - 12;
  // Intended: a tonic high in the register drops two octaves, so bass prompts stay in a steady low range.
  while (t + 12 > 55) t -= 12;
  while (t < 28) t += 12;
  return t;
}

export function generateDegreeId(templateId: string, params: DegreeIdParams, seed: number): DegreeIdQuestion {
  const rng = createRng(seed);
  const key = rng.pick(MAJOR_KEYS);
  const timbre = rng.pick(params.timbres);
  const answer = rng.pick(params.degrees);
  const tonicMidi = tonicMidiInRange(key, params.register[0], params.register[1]);
  const context = cadence(key, tonicMidi);
  const contextEnd = Math.max(...context.map((e) => e.time + e.duration));
  // Bass only: a wrong answer also counts against the chosen degree's bass skill (see `counts`); melody has its own rule there.
  return {
    kind: 'degree-id', templateId, generatorVersion: DEGREE_ID_GENERATOR_VERSION, seed,
    params: isBass(params) ? { ...params, skillOf: Object.fromEntries(params.degrees.map((d) => [d, degreeSkill(params, d)])) } : params,
    key, tonicMidi, timbre,
    context,
    prompt: [{ midi: degreeToMidi(key, answer, promptTonic({ params, tonicMidi })), time: contextEnd + 0.4, duration: 1.0, velocity: 0.8 }],
    choices: [...params.degrees].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)),
    answer,
    skillIds: [degreeSkill(params, answer)],
  };
}

export function resolution(q: DegreeIdQuestion, degree: Degree): NoteEvent[] {
  const i = ORDER.indexOf(degree);
  const tonic = promptTonic(q);
  const midis = i === 0 ? [tonic]
    : i <= 3 ? ORDER.slice(0, i + 1).reverse().map((d) => degreeToMidi(q.key, d, tonic))
    : [...ORDER.slice(i), '1' as Degree].map((d, n) => degreeToMidi(q.key, d, tonic) + (n === ORDER.length - i ? 12 : 0));
  return midis.map((midi, n) => ({ midi, time: n * 0.35, duration: n === midis.length - 1 ? 1.0 : 0.35, velocity: 0.8 }));
}

export const gradeChoice = (q: DegreeIdQuestion, choice: Degree): boolean => choice === q.answer;
