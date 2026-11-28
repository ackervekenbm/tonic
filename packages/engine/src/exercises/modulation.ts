import { arrangement, type Style } from '../arrangement';
import type { NoteEvent } from '../events';
import { createRng } from '../rng';
import { KEYS, tonicMidiInRange, type Key, type PitchClass, type Roman } from '../theory';
import type { Timbre } from './degreeId';
import type { BaseQuestion } from './kinds';

export type ModulationMove = 'up-half' | 'up-whole' | 'to-relative-minor' | 'up-fourth';
export const MODULATION_MOVES: readonly ModulationMove[] = ['up-half', 'up-whole', 'to-relative-minor', 'up-fourth'];
/** How far home moves, in half steps; the relative minor's home is the old key's 6, three half steps below its 1. */
export const MODULATION_SHIFT: Record<ModulationMove, number> = { 'up-half': 1, 'up-whole': 2, 'to-relative-minor': -3, 'up-fourth': 5 };
// Each half is I–IV–V–I: `triad` follows the key's mode, so in minor it is i–iv–V–i (the harmonic V).
const HALF: Roman[] = ['I', 'IV', 'V', 'I'];
export const MODULATION_BARS = HALF.length * 2;

/** `moves`: two or more; `bpm`: [min, max], drawn per question; every move plays the same length, tempo and style. */
export type ModulationParams = { moves: ModulationMove[]; bpm: [number, number]; style: Style; timbres: Timbre[] };
export const MODULATION_GENERATOR_VERSION = 1;
export const modulationSkill = (move: ModulationMove) => `modulation.${move}`;
export interface ModulationQuestion extends BaseQuestion {
  kind: 'modulation'; params: ModulationParams & { skillOf: Record<string, string> };
  /** The first key, always major; `tonicMidi` its home. */
  key: Key; tonicMidi: number; timbre: Timbre; bpm: number; choices: ModulationMove[]; answer: ModulationMove;
}

/** The new key and its home after `move` from a major key whose home is `tonicMidi`. */
export function modulationTarget(from: Key, tonicMidi: number, move: ModulationMove): { key: Key; tonicMidi: number } {
  const shift = MODULATION_SHIFT[move];
  return { key: { tonic: (((from.tonic + shift) % 12) + 12) % 12 as PitchClass, mode: move === 'to-relative-minor' ? 'minor' : 'major' }, tonicMidi: tonicMidi + shift };
}

/**
 * Four bars of I–IV–V–I in the question's key, then straight into four bars of the new key's own cadence (a direct
 * change, no pivot chord), by the same band: only the chords and their bass roots change with `move`.
 */
export function modulationMaterial(q: Pick<ModulationQuestion, 'key' | 'tonicMidi' | 'bpm' | 'seed' | 'timbre'> & { params: Pick<ModulationParams, 'style'> }, move: ModulationMove): NoteEvent[] {
  const to = modulationTarget(q.key, q.tonicMidi, move);
  const half = (key: Key, tonicMidi: number) =>
    arrangement({ key, progression: HALF, bpm: q.bpm, bars: HALF.length, style: q.params.style, seed: q.seed, tonicMidi, timbres: { chords: q.timbre } });
  const offset = (HALF.length * 4 * 60) / q.bpm;
  return [...half(q.key, q.tonicMidi), ...half(to.key, to.tonicMidi).map((e) => ({ ...e, time: e.time + offset }))];
}

/** A random major key and tempo, then the band in that key and the answer's new one; the answer is the move. */
export function generateModulation(templateId: string, params: ModulationParams, seed: number): ModulationQuestion {
  const rng = createRng(seed);
  const answer = rng.pick(params.moves);
  const key = rng.pick(KEYS.major);
  const bpm = rng.int(params.bpm[0], params.bpm[1]);
  const timbre = rng.pick(params.timbres); // one draw, so a piano-staged question keeps its material
  // Home in E3–D♯4, so the new home (−3 … +5) stays in C♯3–G♯4.
  const tonicMidi = tonicMidiInRange(key, 52, 75);
  return {
    kind: 'modulation', templateId, generatorVersion: MODULATION_GENERATOR_VERSION, seed,
    // A wrong answer also counts against the chosen move's skill (see `counts`).
    params: { ...params, skillOf: Object.fromEntries(params.moves.map((m) => [m, modulationSkill(m)])) },
    key, tonicMidi, timbre, bpm,
    // All in the prompt, which sets both keys itself; its last onset is in the last bar, where the answers open.
    context: [],
    prompt: modulationMaterial({ params, key, tonicMidi, bpm, seed, timbre }, answer),
    choices: MODULATION_MOVES.filter((m) => params.moves.includes(m)),
    skillIds: [modulationSkill(answer)],
    answer,
  };
}
