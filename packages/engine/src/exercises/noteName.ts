// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { createRng } from '../rng';
import type { BaseQuestion } from './kinds';

/** Pitch-class names as answers: black keys carry both spellings. */
export const PC_NAMES = ['C', 'C#/Db', 'D', 'D#/Eb', 'E', 'F', 'F#/Gb', 'G', 'G#/Ab', 'A', 'A#/Bb', 'B'] as const;
const isBlack = (pc: number) => PC_NAMES[pc]!.includes('/');

export type NoteNameParams = { set: 'naturals' | 'accidentals'; range: [number, number] };
export const NOTE_NAME_GENERATOR_VERSION = 1;
export interface NoteNameQuestion extends BaseQuestion {
  kind: 'note-name'; params: NoteNameParams; key: null; tonicMidi: null; timbre: null;
  /** The marked key. */
  midi: number; choices: string[];
}

/** A key marked on the keyboard, silent; four names to choose from (the answer and three from the same set), in pitch order. */
export function generateNoteName(templateId: string, params: NoteNameParams, seed: number): NoteNameQuestion {
  const rng = createRng(seed);
  const black = params.set === 'accidentals';
  const keys = Array.from({ length: params.range[1] - params.range[0] + 1 }, (_, i) => params.range[0] + i).filter((m) => isBlack(m % 12) === black);
  const midi = rng.pick(keys);
  const answer = PC_NAMES[midi % 12]!;
  const pool: string[] = PC_NAMES.filter((n, pc) => isBlack(pc) === black && n !== answer);
  const choices = [answer, ...Array.from({ length: 3 }, () => pool.splice(rng.int(0, pool.length - 1), 1)[0]!)];
  return {
    kind: 'note-name', templateId, generatorVersion: NOTE_NAME_GENERATOR_VERSION, seed, params,
    key: null, tonicMidi: null, timbre: null, context: [], prompt: [],
    midi,
    choices: choices.sort((a, b) => PC_NAMES.indexOf(a as never) - PC_NAMES.indexOf(b as never)),
    skillIds: [`notes.${params.set}`],
    answer,
  };
}
