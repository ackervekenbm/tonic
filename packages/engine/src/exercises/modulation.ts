// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { arrangement, loopBassHome, type Style } from '../arrangement';
import type { NoteEvent } from '../events';
import { createRng } from '../rng';
import { KEYS, KEY_SPELLING, MINOR_SPELLING, keyAccidentals, spellOnLetter, tonicMidiInRange, type Key, type PitchClass, type Roman } from '../theory';
import type { Timbre } from './degreeId';
import type { BaseQuestion } from './kinds';

export type ModulationMove = 'up-half' | 'up-whole' | 'to-relative-minor' | 'up-fourth';
export const MODULATION_MOVES: readonly ModulationMove[] = ['up-half', 'up-whole', 'to-relative-minor', 'up-fourth'];
/** How far home moves, in half steps; the relative minor's home is the old key's 6, three half steps below its 1. */
export const MODULATION_SHIFT: Record<ModulationMove, number> = { 'up-half': 1, 'up-whole': 2, 'to-relative-minor': -3, 'up-fourth': 5 };
// Each half is I–IV–V–I: `triad` follows the key's mode, so in minor it is i–iv–V–i (the harmonic V).
const HALF: Roman[] = ['I', 'IV', 'V', 'I'];
export const MODULATION_BARS = HALF.length * 2;
/** Every question's first home sits in E3–D♯4 (`tonicMidiInRange(key, ...MODULATION_RANGE)`), so the new one (−3 … +5) stays in C♯3–G♯4. */
export const MODULATION_RANGE: [number, number] = [52, 75];

/** `moves`: two or more; `bpm`: [min, max], drawn per question; every move plays the same length, tempo and style. */
export type ModulationParams = { moves: ModulationMove[]; bpm: [number, number]; style: Style; timbres: Timbre[] };
// 2: the bass placed from home, the new home's moved from the old by the change.
export const MODULATION_GENERATOR_VERSION = 2;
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
 * change, no pivot chord), by the same band: only the chords and their bass roots change with `move`. The new key's V
 * is a dominant seventh (its ♭7, the new key's 4, added at home + 5), so the new key's own note is heard before its
 * home: up a fourth's half alone would still fit the old key (IV–♭VII–I–IV) but for one B♭.
 */
export function modulationMaterial(q: Pick<ModulationQuestion, 'key' | 'tonicMidi' | 'bpm' | 'seed' | 'timbre'> & { params: Pick<ModulationParams, 'style'> }, move: ModulationMove): NoteEvent[] {
  const to = modulationTarget(q.key, q.tonicMidi, move);
  // The new home's bass moves from the old one by the change itself (up a half step is a half step up), never wrapped.
  const half = (key: Key, tonicMidi: number) =>
    arrangement({ key, progression: HALF, bpm: q.bpm, bars: HALF.length, style: q.params.style, seed: q.seed, tonicMidi, bassMidi: loopBassHome(q.tonicMidi) + tonicMidi - q.tonicMidi, timbres: { chords: q.timbre } });
  const offset = (HALF.length * 4 * 60) / q.bpm;
  const bar = (4 * 60) / q.bpm, five = to.tonicMidi + 7; // V's root in arrangement's close voicing
  const second = half(to.key, to.tonicMidi);
  const seventh = second
    .filter((e) => e.part === 'chords' && e.midi === five && e.time >= 2 * bar - 1e-9 && e.time < 3 * bar - 1e-9)
    .map((e) => ({ ...e, midi: to.tonicMidi + 5 }));
  return [...half(q.key, q.tonicMidi), ...[...second, ...seventh].sort((a, b) => a.time - b.time).map((e) => ({ ...e, time: e.time + offset }))];
}

/** A random major key and tempo, then the band in that key and the answer's new one; the answer is the move. */
// The letters each move climbs: a half or whole step one letter, the relative minor two down, a fourth three up.
const LETTER_STEPS: Record<ModulationMove, number> = { 'up-half': 1, 'up-whole': 1, 'to-relative-minor': -2, 'up-fourth': 3 };
/**
 * Both keys of a move by name, the new one on the letter the interval reaches (F major up a whole step is G major, B
 * major up a whole step C# major; B major's relative minor G# minor), up to seven sharps or flats. Past that (F# major up
 * a whole step: G# major, 8 sharps) the first key takes its other name (Gb major to Ab major). A half step keeps to the
 * keys the course shows (six at most) and otherwise names each key as usual, as a learner sees it on the keyboard:
 * Bb up a half step is Bb to B, not Cb; Db up a half step Db to D, not C# to D.
 */
export function modulationNames(from: Key, move: ModulationMove): [string, string] {
  const to = modulationTarget(from, 0, move).key, mode = to.mode === 'minor' ? 'minor' : 'major';
  const most = move === 'up-half' ? 6 : 7;
  const usual = KEY_SPELLING[from.tonic];
  for (const start of [usual, spellOnLetter(usual, -1, from.tonic), spellOnLetter(usual, 1, from.tonic)]) {
    const name = spellOnLetter(start, LETTER_STEPS[move], to.tonic);
    if (keyAccidentals(start, 'major') <= most && keyAccidentals(name, mode) <= most) return [start, name];
  }
  return [usual, (mode === 'minor' ? MINOR_SPELLING : KEY_SPELLING)[to.tonic]];
}

export function generateModulation(templateId: string, params: ModulationParams, seed: number): ModulationQuestion {
  const rng = createRng(seed);
  const answer = rng.pick(params.moves);
  const key = rng.pick(KEYS.major);
  const bpm = rng.int(params.bpm[0], params.bpm[1]);
  const timbre = rng.pick(params.timbres); // one draw, so a piano-staged question keeps its material
  const tonicMidi = tonicMidiInRange(key, ...MODULATION_RANGE);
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
