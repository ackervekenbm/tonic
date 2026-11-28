import type { Degree, Key } from '../theory';
import { generateDegreeId, type Timbre } from './degreeId';
import type { BaseQuestion } from './kinds';

export type HumParams = { degrees: Degree[]; register: [number, number]; timbres: Timbre[] };
export const HUM_GENERATOR_VERSION = 1;
export const SELF_GRADES = ['nailed', 'close', 'missed'] as const;
/** The cadence, then the learner hums `answer`; `prompt` (the target) plays only on Reveal. */
export interface HumQuestion extends BaseQuestion {
  kind: 'hum'; params: HumParams; key: Key; tonicMidi: number; timbre: Timbre; answer: Degree;
}

// The same draws as a melody degree-id question (key, timbre, degree), so staging regenerates it on piano.
export function generateHum(templateId: string, params: HumParams, seed: number): HumQuestion {
  const { key, tonicMidi, timbre, context, prompt, answer, skillIds } = generateDegreeId(templateId, { mode: 'major', ...params }, seed);
  return { kind: 'hum', templateId, generatorVersion: HUM_GENERATOR_VERSION, seed, params, key, tonicMidi, timbre, context, prompt, answer, skillIds };
}
