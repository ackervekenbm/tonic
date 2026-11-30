// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { arrangement, type Style } from '../arrangement';
import type { NoteEvent } from '../events';
import { createRng } from '../rng';
import { KEYS, tonicMidiInRange, type Key, type Roman } from '../theory';
import type { Timbre } from './degreeId';
import type { BaseQuestion } from './kinds';

export type ProgressionSet = 'loops' | 'cadences' | 'borrowed';
// A cadence is the ending after this setup, so every cadence is four bars and only its last two chords differ.
const SETUP: Roman[] = ['I', 'IV'];
/** Every progression a set offers, in major, one chord a bar; all of a set the same length, so length never gives one away. */
export const PROGRESSIONS: Record<ProgressionSet, Record<string, Roman[]>> = {
  loops: {
    axis: ['I', 'V', 'vi', 'IV'],
    'axis-vi': ['vi', 'IV', 'I', 'V'],
    'doo-wop': ['I', 'vi', 'IV', 'V'],
    'fifties-ii': ['I', 'vi', 'ii', 'V'],
    'three-chord': ['I', 'IV', 'V', 'IV'],
  },
  cadences: {
    authentic: [...SETUP, 'V', 'I'],
    plagal: [...SETUP, 'IV', 'I'],
    half: [...SETUP, 'ii', 'V'],
    deceptive: [...SETUP, 'V', 'vi'],
  },
  borrowed: {
    'mixo-vamp': ['I', 'bVII', 'IV', 'I'],
    'minor-iv': ['I', 'IV', 'iv', 'I'],
    'aeolian-climb': ['I', 'bVI', 'bVII', 'I'],
  },
};

/** `choices`: ids from `PROGRESSIONS[set]`; `bpm`: [min, max], drawn per question; all in major. */
export type ProgressionIdParams = { set: ProgressionSet; choices: string[]; bpm: [number, number]; style: Style; timbres: Timbre[] };
// 2: home in 52–75, the bass placed from home (arrangement `BASS_SPAN`).
export const PROGRESSION_ID_GENERATOR_VERSION = 2;
export const progressionSkill = (set: ProgressionSet, id: string) => `${set === 'cadences' ? 'cadence' : 'progression'}.${id}`;
/** Loops play twice, cadences and borrowed progressions once. */
export const passesOf = (set: ProgressionSet) => (set === 'loops' ? 2 : 1);
export interface ProgressionIdQuestion extends BaseQuestion {
  kind: 'progression-id'; params: ProgressionIdParams & { skillOf: Record<string, string> };
  key: Key; tonicMidi: number; timbre: Timbre; bpm: number; choices: string[]; answer: string;
}

/**
 * Progression `id` played by the band in the question's key, tempo, style and seed, `passes` times: only the chords and
 * their bass roots change with `id` (no melody, the drums depend on the seed alone).
 */
export function progressionMaterial(q: Pick<ProgressionIdQuestion, 'key' | 'tonicMidi' | 'bpm' | 'seed' | 'timbre'> & { params: ProgressionIdParams }, id: string, passes = 1): NoteEvent[] {
  const progression = PROGRESSIONS[q.params.set][id]!;
  return arrangement({
    key: q.key, progression, bpm: q.bpm, bars: progression.length * passes, style: q.params.style, seed: q.seed, tonicMidi: q.tonicMidi,
    timbres: { chords: q.timbre },
  });
}

/** A random major key and tempo, then the answer's progression as the prompt; the answer is its id. */
export function generateProgressionId(templateId: string, params: ProgressionIdParams, seed: number): ProgressionIdQuestion {
  const rng = createRng(seed);
  const answer = rng.pick(params.choices);
  const key = rng.pick(KEYS.major);
  const bpm = rng.int(params.bpm[0], params.bpm[1]);
  const timbre = rng.pick(params.timbres); // one draw, so a piano-staged question keeps its material
  const tonicMidi = tonicMidiInRange(key, 52, 75); // E3–D♯4, as modulation's MODULATION_RANGE: no chords down in G2–B2
  return {
    kind: 'progression-id', templateId, generatorVersion: PROGRESSION_ID_GENERATOR_VERSION, seed,
    // A wrong answer also counts against the chosen progression's skill (see `counts`).
    params: { ...params, skillOf: Object.fromEntries(params.choices.map((c) => [c, progressionSkill(params.set, c)])) },
    key, tonicMidi, timbre, bpm,
    // All in the prompt: the progression sets its own key, so it plays even after a question in the same key. Its last
    // onset is in the last bar, where the player opens the answers.
    context: [],
    prompt: progressionMaterial({ params, key, tonicMidi, bpm, seed, timbre }, answer, passesOf(params.set)),
    choices: Object.keys(PROGRESSIONS[params.set]).filter((c) => params.choices.includes(c)),
    skillIds: [progressionSkill(params.set, answer)],
    answer,
  };
}
