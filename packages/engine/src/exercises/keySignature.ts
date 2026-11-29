// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { createRng } from '../rng';
import { KEY_SPELLING, MINOR_SPELLING, fifthsOrder, keySignature, type PitchClass } from '../theory';
import type { BaseQuestion } from './kinds';

/** `mode: 'minor'` asks for the minor key of the signature (default major). */
export type KeySignatureParams = { keys: 'all'; mode?: 'major' | 'minor' };
// Stays 1: without `mode` the output is unchanged.
export const KEY_SIGNATURE_GENERATOR_VERSION = 1;
export interface KeySignatureQuestion extends BaseQuestion {
  kind: 'key-signature'; params: KeySignatureParams; key: null; tonicMidi: null; timbre: null;
  sharps: number; flats: number;
  /** Key spellings (`KEY_SPELLING`, minor: `MINOR_SPELLING`), around the circle of fifths. */
  choices: string[];
}

/** Minor keys around the circle of fifths, spelled as `MINOR_SPELLING` (each the relative minor of `fifthsOrder`'s key). */
export const minorFifthsOrder = ['A', 'E', 'B', 'F#', 'C#', 'G#', 'Eb', 'Bb', 'F', 'C', 'G', 'D'] as const;

/** A major (or minor) key's signature, silent; four keys to choose from (the answer and three others). */
export function generateKeySignature(templateId: string, params: KeySignatureParams, seed: number): KeySignatureQuestion {
  const rng = createRng(seed);
  const tonic = rng.int(0, 11) as PitchClass;
  const minor = params.mode === 'minor';
  const order: readonly string[] = minor ? minorFifthsOrder : fifthsOrder;
  const answer = (minor ? MINOR_SPELLING : KEY_SPELLING)[tonic];
  const pool = order.filter((k) => k !== answer);
  const choices = [answer, ...Array.from({ length: 3 }, () => pool.splice(rng.int(0, pool.length - 1), 1)[0]!)];
  return {
    kind: 'key-signature', templateId, generatorVersion: KEY_SIGNATURE_GENERATOR_VERSION, seed, params,
    key: null, tonicMidi: null, timbre: null, context: [], prompt: [],
    ...keySignature({ tonic, mode: minor ? 'minor' : 'major' }),
    choices: choices.sort((a, b) => order.indexOf(a) - order.indexOf(b)),
    skillIds: [keySignatureSkill(params)],
    answer,
  };
}

export const keySignatureSkill = (params: KeySignatureParams) => (params.mode === 'minor' ? 'theory.key-signatures.minor' : 'theory.key-signatures');
