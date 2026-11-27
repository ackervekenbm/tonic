import type { NoteEvent } from '../events';
import { createRng } from '../rng';
import { MAJOR_KEYS, cadence, degreeToMidi, tonicMidiInRange, type Degree, type Key } from '../theory';

export type Timbre = 'piano' | 'synth' | 'organ' | 'pluck';
export interface DegreeIdParams { mode: 'major'; degrees: Degree[]; timbres: Timbre[]; register: [number, number] }
export const DEGREE_ID_GENERATOR_VERSION = 1;
export interface DegreeIdQuestion {
  templateId: string; generatorVersion: number; seed: number; params: DegreeIdParams;
  key: Key; tonicMidi: number; timbre: Timbre;
  context: NoteEvent[]; prompt: NoteEvent[]; choices: Degree[]; answer: Degree; skillIds: string[];
}

const ORDER: Degree[] = ['1', '2', '3', '4', '5', '6', '7'];

export function generateDegreeId(templateId: string, params: DegreeIdParams, seed: number): DegreeIdQuestion {
  const rng = createRng(seed);
  const key = rng.pick(MAJOR_KEYS);
  const timbre = rng.pick(params.timbres);
  const answer = rng.pick(params.degrees);
  const tonicMidi = tonicMidiInRange(key, params.register[0], params.register[1]);
  const context = cadence(key, tonicMidi);
  const contextEnd = Math.max(...context.map((e) => e.time + e.duration));
  return {
    templateId, generatorVersion: DEGREE_ID_GENERATOR_VERSION, seed, params, key, tonicMidi, timbre,
    context,
    prompt: [{ midi: degreeToMidi(key, answer, tonicMidi), time: contextEnd + 0.4, duration: 1.0, velocity: 0.8 }],
    choices: [...params.degrees].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)),
    answer,
    skillIds: [`degree.${answer}.major`],
  };
}

export function resolution(q: DegreeIdQuestion, degree: Degree): NoteEvent[] {
  const i = ORDER.indexOf(degree);
  const midis = i === 0 ? [q.tonicMidi]
    : i <= 3 ? ORDER.slice(0, i + 1).reverse().map((d) => degreeToMidi(q.key, d, q.tonicMidi))
    : [...ORDER.slice(i), '1' as Degree].map((d, n) => degreeToMidi(q.key, d, q.tonicMidi) + (n === ORDER.length - i ? 12 : 0));
  return midis.map((midi, n) => ({ midi, time: n * 0.35, duration: n === midis.length - 1 ? 1.0 : 0.35, velocity: 0.8 }));
}

export const gradeChoice = (q: DegreeIdQuestion, choice: Degree): boolean => choice === q.answer;
