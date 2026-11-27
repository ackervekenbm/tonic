import { createRng } from '../rng';
import { KEY_SPELLING, fifthsOrder, keySignature, type PitchClass } from '../theory';
import type { BaseQuestion } from './kinds';

export type KeySignatureParams = { keys: 'all' };
export const KEY_SIGNATURE_GENERATOR_VERSION = 1;
export interface KeySignatureQuestion extends BaseQuestion {
  kind: 'key-signature'; params: KeySignatureParams; key: null; tonicMidi: null; timbre: null;
  sharps: number; flats: number;
  /** Key spellings (`KEY_SPELLING`), around the circle of fifths. */
  choices: string[];
}

/** A major key's signature, silent; four keys to choose from (the answer and three others). */
export function generateKeySignature(templateId: string, params: KeySignatureParams, seed: number): KeySignatureQuestion {
  const rng = createRng(seed);
  const tonic = rng.int(0, 11) as PitchClass;
  const answer = KEY_SPELLING[tonic];
  const pool: string[] = fifthsOrder.filter((k) => k !== answer);
  const choices = [answer, ...Array.from({ length: 3 }, () => pool.splice(rng.int(0, pool.length - 1), 1)[0]!)];
  return {
    kind: 'key-signature', templateId, generatorVersion: KEY_SIGNATURE_GENERATOR_VERSION, seed, params,
    key: null, tonicMidi: null, timbre: null, context: [], prompt: [],
    ...keySignature({ tonic, mode: 'major' }),
    choices: choices.sort((a, b) => fifthsOrder.indexOf(a as never) - fifthsOrder.indexOf(b as never)),
    skillIds: ['theory.key-signatures'],
    answer,
  };
}
