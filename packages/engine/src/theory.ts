import { Key as TonalKey } from 'tonal';
import type { NoteEvent } from './events';

export type Mode = 'major';
export type PitchClass = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11;
export interface Key { tonic: PitchClass; mode: Mode }
export type Degree = '1' | '2' | '3' | '4' | '5' | '6' | '7';

export const KEY_SPELLING: Record<PitchClass, string> = {
  0: 'C', 1: 'Db', 2: 'D', 3: 'Eb', 4: 'E', 5: 'F', 6: 'F#', 7: 'G', 8: 'Ab', 9: 'A', 10: 'Bb', 11: 'B',
};
export const MAJOR_KEYS: readonly Key[] = ([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const).map((tonic) => ({ tonic, mode: 'major' }));

const MAJOR_OFFSETS = [0, 2, 4, 5, 7, 9, 11];
const SYLLABLE: Record<string, string> = { C: 'do', D: 're', E: 'mi', F: 'fa', G: 'sol', A: 'la', B: 'si' };
const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLATS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

export const keyId = (key: Key): string => `${KEY_SPELLING[key.tonic]}:${key.mode}`;

export const degreeToMidi = (_key: Key, degree: Degree, tonicMidi: number): number =>
  tonicMidi + MAJOR_OFFSETS[Number(degree) - 1]!;

export function tonicMidiInRange(key: Key, low: number, high: number): number {
  const m = low + ((key.tonic - low) % 12 + 12) % 12;
  if (m + 12 > high) throw new RangeError('range too narrow for an octave above the tonic');
  return m;
}

export function noteName(midi: number, key: Key, style: 'letter' | 'fixed-do'): string {
  const pc = ((midi % 12) + 12) % 12;
  const scale = TonalKey.majorKey(KEY_SPELLING[key.tonic]).scale;
  const inKey = scale.find((n) => spellPc(n) === pc);
  // Out-of-scale notes: flats in flat keys, sharps otherwise.
  const name = inKey ?? ((scale.some((n) => n.includes('b')) ? FLATS : SHARPS)[pc] as string);
  return style === 'letter' ? name : SYLLABLE[name[0]!]! + name.slice(1);
}

function spellPc(n: string): number {
  const base = SHARPS.indexOf(n[0]!);
  const acc = [...n.slice(1)].reduce((a, c) => a + (c === '#' ? 1 : -1), 0);
  return (((base + acc) % 12) + 12) % 12;
}

const CHORD_ROOTS = [0, 5, 7, 0];
export function cadence(_key: Key, tonicMidi: number): NoteEvent[] {
  return CHORD_ROOTS.flatMap((root, i) => {
    const bass = tonicMidi - 12 + root;
    return [bass, bass + 12, bass + 16, bass + 19].map((midi) => ({ midi, time: i * 0.6, duration: 0.55, velocity: 0.7 }));
  });
}
