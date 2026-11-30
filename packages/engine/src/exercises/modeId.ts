// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { arrangement } from '../arrangement';
import type { NoteEvent } from '../events';
import { createRng, type Rng } from '../rng';
import { KEYS, MODE_OFFSETS, cadence, tonicMidiInRange, triad, type Degree, type Key, type Mode, type Roman } from '../theory';
import type { Timbre } from './degreeId';
import { NOTE_GAP, NOTE_LENGTH } from './dictation';
import type { BaseQuestion } from './kinds';

/**
 * `cadence`: the mode's cadence, then its home chord held; `phrase`: a short tune in the mode over a held low home;
 * `arrangement`: a 4-bar pop loop in the mode (`MODE_LOOPS`) with a melody on 1-3-5, 6 and 7.
 */
export type ModeIdParams = { modes: Mode[]; material: 'cadence' | 'phrase' | 'arrangement'; register: [number, number]; timbres: Timbre[] };
// 3: the band loop's bass placed from home (and its home from 52–75, unbumped: no content template plays a band yet). 2: the voice-led cadence (1: root-position block chords); otherwise unchanged.
export const MODE_ID_GENERATOR_VERSION = 3;
export const MODE_ORDER: Mode[] = ['major', 'minor', 'mixolydian', 'dorian'];
const isPair = (modes: Mode[], a: Mode, b: Mode) => modes.length === 2 && modes.includes(a) && modes.includes(b);
/** One skill per pair taught on its own (major/minor, major/Mixolydian, minor/Dorian); any other set is `mode.modal`. */
export const modeSkill = (modes: Mode[]) =>
  isPair(modes, 'major', 'minor') ? 'mode.major-minor'
    : isPair(modes, 'major', 'mixolydian') ? 'mode.mixolydian'
      : isPair(modes, 'minor', 'dorian') ? 'mode.dorian'
        : 'mode.modal';
/** The answer is the mode; `phrase` (phrase material only, scale steps from home) is kept so feedback can play the same tune in another mode. */
export interface ModeIdQuestion extends BaseQuestion {
  kind: 'mode-id'; params: ModeIdParams; key: Key; tonicMidi: number; timbre: Timbre;
  choices: Mode[]; answer: Mode; phrase: number[] | null;
}

// The mode's defining degrees all sound: 3 in bar 1, 6 in bar 2, 7 in the last bar (not over V, minor's raised 7).
const LOOP_MELODY: Degree[] = ['1', '3', '5', '3', '4', '6', '4', '6', '5', '2', '5', '2', '3', '2', '7', '1'];
// Mixolydian's own, to fit ♭VII in bar 2 and IV in bar 3 (the shared 6 would rub on ♭VII's root); same rhythm.
const MIXOLYDIAN_MELODY: Degree[] = ['1', '3', '5', '3', '4', '7', '4', '2', '6', '4', '1', '4', '3', '2', '7', '1'];
// One chord a bar, the same length and timing in every mode so only the mode differs: I–IV–V–I (minor's i–iv–V–i from
// `triad`), Mixolydian's I–♭VII–IV–I and Dorian's i–IV–i–IV, each the mode's own move.
export const MODE_LOOPS: Record<Mode, Roman[]> = { major: ['I', 'IV', 'V', 'I'], minor: ['I', 'IV', 'V', 'I'], mixolydian: ['I', 'bVII', 'IV', 'I'], dorian: ['i', 'IV', 'i', 'IV'] };
const DRONE_LEAD = 1; // seconds of drone alone before the tune
const LOWEST = -2, HIGHEST = 6; // scale steps from home: 6 and 7 below it, up to 7 above

/**
 * 5–8 notes from 1 back to 1, moving at most two scale steps at a time (6 and 7 may sit below home), in scale steps
 * from home (0 = 1, 2 = 3, −1 = the 7 below). Redrawn from the same rng until it holds 3, so the third is heard, and
 * 7 (Mixolydian's ♭7) or 6 (Dorian's bright 6) when those are among the choices.
 */
function makePhrase(rng: Rng, modes: Mode[]): number[] {
  const needs = [[2], ...(modes.includes('mixolydian') ? [[6, -1]] : []), ...(modes.includes('dorian') ? [[5, -2]] : [])];
  for (;;) {
    const n = rng.int(5, 8);
    const steps = [0];
    for (let i = 1; i < n - 1; i++) {
      const prev = steps[i - 1]!, left = n - 1 - i; // moves after this note
      const options = [-2, -1, 1, 2].map((m) => prev + m).filter((s) => s >= LOWEST && s <= HIGHEST && Math.abs(s) <= 2 * left);
      steps.push(rng.pick(options));
    }
    steps.push(0);
    if (needs.every((ss) => ss.some((s) => steps.includes(s)))) return steps;
  }
}

/** A scale step from home (see `makePhrase`) as a pitch in `key`. */
const stepMidi = (key: Key, tonicMidi: number, s: number) => tonicMidi + MODE_OFFSETS[key.mode][(s + 7) % 7]! + (s < 0 ? -12 : 0);

/** The question's material voiced in `mode` (same home, same tune): the question itself, or feedback in another mode. */
export function modeMaterial(q: Pick<ModeIdQuestion, 'params' | 'key' | 'tonicMidi' | 'phrase' | 'seed' | 'timbre'>, mode: Mode): NoteEvent[] {
  const key: Key = { tonic: q.key.tonic, mode };
  if (q.params.material === 'arrangement')
    return arrangement({
      key, progression: MODE_LOOPS[mode], bpm: 90, bars: 4, style: 'pop', melody: mode === 'mixolydian' ? MIXOLYDIAN_MELODY : LOOP_MELODY, seed: q.seed, tonicMidi: q.tonicMidi,
      timbres: { chords: q.timbre, melody: q.timbre },
    });
  if (!q.phrase) {
    const ctx = cadence(key, q.tonicMidi);
    const at = Math.max(...ctx.map((e) => e.time + e.duration)) + 0.4;
    return [...ctx, ...triad(key, 'I', q.tonicMidi).map((midi) => ({ midi, time: at, duration: 1.2, velocity: 0.8 }))];
  }
  const tune = q.phrase.map((s, i) => ({ midi: stepMidi(key, q.tonicMidi, s), time: DRONE_LEAD + i * NOTE_GAP, duration: NOTE_LENGTH, velocity: 0.8 }));
  tune.at(-1)!.duration = 1;
  // The drone comes first, so the last event is the tune's last note (the player opens the answers at its onset).
  return [{ midi: q.tonicMidi - 12, time: 0, duration: tune.at(-1)!.time + 1, velocity: 0.5 }, ...tune];
}

export function generateModeId(templateId: string, params: ModeIdParams, seed: number): ModeIdQuestion {
  const rng = createRng(seed);
  const answer = rng.pick(params.modes);
  const key = rng.pick(KEYS[answer]);
  const timbre = rng.pick(params.timbres); // one draw, so a piano-staged question keeps its material
  // The band, as progression-id and the band tap-beat: home in E3–D♯4, so no bass down to F1 nor chords in G2–B2.
  const tonicMidi = params.material === 'arrangement' ? tonicMidiInRange(key, 52, 75) : tonicMidiInRange(key, params.register[0], params.register[1]);
  const phrase = params.material === 'phrase' ? makePhrase(rng, params.modes) : null;
  return {
    kind: 'mode-id', templateId, generatorVersion: MODE_ID_GENERATOR_VERSION, seed, params,
    key, tonicMidi, timbre, phrase,
    // All in the prompt: the cadence is the question, so it plays even when the previous question was in the same key.
    context: [],
    prompt: modeMaterial({ params, key, tonicMidi, phrase, seed, timbre }, answer),
    choices: MODE_ORDER.filter((m) => params.modes.includes(m)),
    skillIds: [modeSkill(params.modes)],
    answer,
  };
}
