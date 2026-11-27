import { createRng } from '../rng';
import { MAJOR_KEYS, cadence, tonicMidiInRange, triad, type Key, type Roman } from '../theory';
import type { Timbre } from './degreeId';
import type { BaseQuestion } from './kinds';

export type ChordIdParams = { chords: Roman[]; register: [number, number]; timbres: Timbre[] };
export const CHORD_ID_GENERATOR_VERSION = 1;
export const ROMANS: Roman[] = ['I', 'IV', 'V'];
/** Skill ids are slugs, so the numeral is lower case: `chord.iv.major`. */
export const chordSkill = (c: Roman) => `chord.${c.toLowerCase()}.major`;
export interface ChordIdQuestion extends BaseQuestion {
  kind: 'chord-id'; params: ChordIdParams & { skillOf: Record<string, string> };
  key: Key; tonicMidi: number; timbre: Timbre; choices: Roman[]; answer: Roman;
}

/** The cadence, then one of its chords (I, IV or V) as the prompt. */
export function generateChordId(templateId: string, params: ChordIdParams, seed: number): ChordIdQuestion {
  const rng = createRng(seed);
  const key = rng.pick(MAJOR_KEYS);
  const timbre = rng.pick(params.timbres); // one draw, so a piano-staged question keeps its chord
  const answer = rng.pick(params.chords);
  const tonicMidi = tonicMidiInRange(key, params.register[0], params.register[1]);
  const context = cadence(key, tonicMidi);
  const contextEnd = Math.max(...context.map((e) => e.time + e.duration));
  return {
    kind: 'chord-id', templateId, generatorVersion: CHORD_ID_GENERATOR_VERSION, seed,
    // A wrong answer also counts against the chosen chord's skill (see `counts`).
    params: { ...params, skillOf: Object.fromEntries(params.chords.map((c) => [c, chordSkill(c)])) },
    key, tonicMidi, timbre,
    context,
    prompt: triad(key, answer, tonicMidi).map((midi) => ({ midi, time: contextEnd + 0.4, duration: 1.2, velocity: 0.8 })),
    choices: ROMANS.filter((r) => params.chords.includes(r)),
    skillIds: [chordSkill(answer)],
    answer,
  };
}
