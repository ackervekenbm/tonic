import type { NoteEvent } from '../events';
import { createRng, type Rng } from '../rng';
import { KEYS, cadence, degreeToMidi, tonicMidiInRange, triad, type Degree, type Key, type Mode } from '../theory';
import type { Timbre } from './degreeId';
import { NOTE_GAP, NOTE_LENGTH } from './dictation';
import type { BaseQuestion } from './kinds';

/** `cadence`: the mode's cadence, then its home chord held; `phrase`: a short tune in the mode over a held low home. */
export type ModeIdParams = { modes: Mode[]; material: 'cadence' | 'phrase'; register: [number, number]; timbres: Timbre[] };
export const MODE_ID_GENERATOR_VERSION = 1;
export const MODE_ORDER: Mode[] = ['major', 'minor', 'mixolydian', 'dorian'];
export const modeSkill = (modes: Mode[]) =>
  modes.length === 2 && modes.includes('major') && modes.includes('minor') ? 'mode.major-minor' : 'mode.modal';
/** The answer is the mode; `phrase` (phrase material only) is kept so feedback can play the same tune in another mode. */
export interface ModeIdQuestion extends BaseQuestion {
  kind: 'mode-id'; params: ModeIdParams; key: Key; tonicMidi: number; timbre: Timbre;
  choices: Mode[]; answer: Mode; phrase: Degree[] | null;
}

const DRONE_LEAD = 1; // seconds of drone alone before the tune

/**
 * 5–8 notes from 1 back to 1: an arch up and down, the last inner note 3 so the third is always heard. With
 * Mixolydian in the choices it holds 7 (its ♭7), with Dorian 6 (its bright 6).
 */
function makePhrase(rng: Rng, modes: Mode[]): Degree[] {
  const inner = rng.int(5, 8) - 3; // notes besides the two 1s and the closing 3
  const pool: Degree[] = [...(modes.includes('mixolydian') ? ['7' as const] : []), ...(modes.includes('dorian') ? ['6' as const] : [])];
  while (pool.length < inner) pool.push(rng.pick(['2', '3', '4', '5', '6', '7'] as const));
  pool.sort();
  const up: Degree[] = [], down: Degree[] = [];
  for (const d of pool) (rng.next() < 0.5 ? up : down).push(d);
  return ['1', ...up, ...down.reverse(), '3', '1'];
}

/** The question's material voiced in `mode` (same home, same tune): the question itself, or feedback in another mode. */
export function modeMaterial(q: Pick<ModeIdQuestion, 'params' | 'key' | 'tonicMidi' | 'phrase'>, mode: Mode): NoteEvent[] {
  const key: Key = { tonic: q.key.tonic, mode };
  if (!q.phrase) {
    const ctx = cadence(key, q.tonicMidi);
    const at = Math.max(...ctx.map((e) => e.time + e.duration)) + 0.4;
    return [...ctx, ...triad(key, 'I', q.tonicMidi).map((midi) => ({ midi, time: at, duration: 1.2, velocity: 0.8 }))];
  }
  const tune = q.phrase.map((d, i) => ({ midi: degreeToMidi(key, d, q.tonicMidi), time: DRONE_LEAD + i * NOTE_GAP, duration: NOTE_LENGTH, velocity: 0.8 }));
  tune.at(-1)!.duration = 1;
  // The drone comes first, so the last event is the tune's last note (the player opens the answers at its onset).
  return [{ midi: q.tonicMidi - 12, time: 0, duration: tune.at(-1)!.time + 1, velocity: 0.5 }, ...tune];
}

export function generateModeId(templateId: string, params: ModeIdParams, seed: number): ModeIdQuestion {
  const rng = createRng(seed);
  const answer = rng.pick(params.modes);
  const key = rng.pick(KEYS[answer]);
  const timbre = rng.pick(params.timbres); // one draw, so a piano-staged question keeps its material
  const tonicMidi = tonicMidiInRange(key, params.register[0], params.register[1]);
  const phrase = params.material === 'phrase' ? makePhrase(rng, params.modes) : null;
  return {
    kind: 'mode-id', templateId, generatorVersion: MODE_ID_GENERATOR_VERSION, seed, params,
    key, tonicMidi, timbre, phrase,
    // All in the prompt: the cadence is the question, so it plays even when the previous question was in the same key.
    context: [],
    prompt: modeMaterial({ params, key, tonicMidi, phrase }, answer),
    choices: MODE_ORDER.filter((m) => params.modes.includes(m)),
    skillIds: [modeSkill(params.modes)],
    answer,
  };
}
