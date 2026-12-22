// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import type { NoteEvent } from './events';

export type Mode = 'major' | 'minor' | 'mixolydian' | 'dorian';
export type PitchClass = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11;
export interface Key { tonic: PitchClass; mode: Mode }
export type Degree = '1' | '2' | '3' | '4' | '5' | '6' | '7';

export const KEY_SPELLING: Record<PitchClass, string> = {
  0: 'C', 1: 'Db', 2: 'D', 3: 'Eb', 4: 'E', 5: 'F', 6: 'F#', 7: 'G', 8: 'Ab', 9: 'A', 10: 'Bb', 11: 'B',
};
/** Minor keys spelled as the usual key signatures (C# and G# minor, Eb and Bb minor). */
export const MINOR_SPELLING: Record<PitchClass, string> = {
  0: 'C', 1: 'C#', 2: 'D', 3: 'Eb', 4: 'E', 5: 'F', 6: 'F#', 7: 'G', 8: 'G#', 9: 'A', 10: 'Bb', 11: 'B',
};
const keysOf = (mode: Mode): readonly Key[] => ([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const).map((tonic) => ({ tonic, mode }));
export const MAJOR_KEYS = keysOf('major');
export const MINOR_KEYS = keysOf('minor');
/** The 12 keys of each mode, the pool a generator draws from. */
export const KEYS: Record<Mode, readonly Key[]> = { major: MAJOR_KEYS, minor: MINOR_KEYS, mixolydian: keysOf('mixolydian'), dorian: keysOf('dorian') };

export const MODE_OFFSETS: Record<Mode, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
};
const MAJOR_OFFSETS = MODE_OFFSETS.major;
// Mixolydian and Dorian are spelled from their parent major: the degree of it they start on.
const PARENT_DEGREE = { mixolydian: 4, dorian: 1 } as const;
const SYLLABLE: Record<string, string> = { C: 'do', D: 're', E: 'mi', F: 'fa', G: 'sol', A: 'la', B: 'si' };
const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLATS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

/** The seven notes from `home`, one per letter. */
const spell = (home: string, offsets: number[]) => offsets.map((o, i) => spellOnLetter(home, i, spellPc(home) + o));

/** The key's seven notes from home, spelled (A minor: A B C D E F G; G Mixolydian from C major). */
export function scaleOf({ tonic, mode }: Key): string[] {
  if (mode === 'major') return spell(KEY_SPELLING[tonic], MODE_OFFSETS.major);
  if (mode === 'minor') return spell(MINOR_SPELLING[tonic], MODE_OFFSETS.minor);
  const i = PARENT_DEGREE[mode];
  const parent = KEY_SPELLING[((tonic - MAJOR_OFFSETS[i]! + 12) % 12) as PitchClass];
  return spell(spellOnLetter(parent, i, tonic), MODE_OFFSETS[mode]);
}

/**
 * How two keys share notes or home: 'relative' for a major and a minor key with the same notes (minor's home three half
 * steps below major's, A minor and C major), 'parallel' for a major and a minor key on the same home (A minor and A
 * major), else null. Modes are left out: Mixolydian and Dorian share a parent major's notes, but only major and minor
 * are called relative or parallel here.
 */
export function keyRelation(a: { tonic: number; mode: Mode }, b: { tonic: number; mode: Mode }): 'relative' | 'parallel' | null {
  const major = a.mode === 'major' ? a : b.mode === 'major' ? b : null, minor = a.mode === 'minor' ? a : b.mode === 'minor' ? b : null;
  if (!major || !minor) return null;
  return major.tonic === minor.tonic ? 'parallel' : (major.tonic - minor.tonic + 12) % 12 === 3 ? 'relative' : null;
}
export const keyId = (key: Key): string => `${scaleOf(key)[0]}:${key.mode}`;

export const degreeToMidi = (key: Key, degree: Degree, tonicMidi: number): number =>
  tonicMidi + MODE_OFFSETS[key.mode][Number(degree) - 1]!;

/** A degree as shown: '♭3' where the mode's degree is a half step below major's, else '3'. */
export function degreeLabel(key: Key | Mode, d: Degree): string {
  const mode = typeof key === 'string' ? key : key.mode;
  const i = Number(d) - 1;
  return MODE_OFFSETS[mode][i]! < MAJOR_OFFSETS[i]! ? `♭${d}` : d;
}
/** A degree as said ("flat 3", "3"); the web translates around it. */
export const degreeSpoken = (key: Key | Mode, d: Degree): string => degreeLabel(key, d).replace('♭', 'flat ');

export function tonicMidiInRange(key: Key, low: number, high: number): number {
  const m = low + ((key.tonic - low) % 12 + 12) % 12;
  if (m + 12 > high) throw new RangeError('range too narrow for an octave above the tonic');
  return m;
}

export function noteName(midi: number, key: Key, style: 'letter' | 'fixed-do'): string {
  const pc = ((midi % 12) + 12) % 12;
  const scale = scaleOf(key);
  // Minor's raised 7th (harmonic minor) is the 7th letter sharpened: C# in D minor, not Db.
  const names = key.mode === 'minor' ? [...scale, spellOnLetter(scale[0]!, 6, key.tonic + 11)] : scale;
  const inKey = names.find((n) => spellPc(n) === pc);
  // Out-of-scale notes: flats in flat keys, sharps otherwise.
  const name = inKey ?? ((scale.some((n) => n.includes('b')) ? FLATS : SHARPS)[pc] as string);
  return inNotation(name, style);
}

/** A letter name ("F#") in the learner's notation: as is, or fixed-do ("fa#"). */
export const inNotation = (name: string, style: 'letter' | 'fixed-do') => (style === 'letter' ? name : SYLLABLE[name[0]!]! + name.slice(1));

const LETTERS = 'CDEFGAB';
/** Pitch class `pc` spelled on the letter `steps` letters above `name`'s (below when negative): G, −1 and 6 give F#. */
export function spellOnLetter(name: string, steps: number, pc: number): string {
  const letter = LETTERS[(LETTERS.indexOf(name[0]!) + steps + 70) % 7]!;
  const acc = ((((pc - SHARPS.indexOf(letter)) % 12) + 18) % 12) - 6;
  return letter + (acc > 0 ? '#' : 'b').repeat(Math.abs(acc));
}

/**
 * A half or whole step from `a` to `b` (MIDI) named on neighbouring letters, as Notes & keyboard teaches: G down to F#,
 * E up to F, never G to Gb. A black key `a` takes the spelling that keeps the pair plainest (Bb up to C, not A# to B#),
 * else its sharp going up and its flat going down.
 */
export function stepNames(a: number, b: number): [string, string] {
  const up = b > a, pc = (m: number) => ((m % 12) + 12) % 12;
  const starts = up ? [SHARPS[pc(a)]!, FLATS[pc(a)]!] : [FLATS[pc(a)]!, SHARPS[pc(a)]!];
  const pairs = starts.map((x): [string, string] => [x, spellOnLetter(x, up ? 1 : -1, pc(b))]);
  const accidentals = (p: string[]) => p.join('').replace(/[A-G]/g, '').length;
  return pairs.reduce((best, p) => (accidentals(p) < accidentals(best) ? p : best));
}

/** A key's sharps or flats (G# major: 8, a theoretical key); a double sharp or flat in the name counts as past 7. */
export const keyAccidentals = (name: string, mode: 'major' | 'minor') =>
  /##|bb/.test(name) ? Infinity : spell(name, MODE_OFFSETS[mode]).join('').replace(/[A-G]/g, '').length;

function spellPc(n: string): number {
  const base = SHARPS.indexOf(n[0]!);
  const acc = [...n.slice(1)].reduce((a, c) => a + (c === '#' ? 1 : -1), 0);
  return (((base + acc) % 12) + 12) % 12;
}

// Each chord as [bass, ...upper voices] in semitones from home, voice-led: common tones held, the rest moving by step
// (C major: C3 | C4 E4 G4, F3 | C4 F4 A4, G3 | B3 D4 G4, C3 | C4 E4 G4), the bass on the roots. Major I–IV–V–I and
// minor i–iv–V–i (harmonic V). The modes share one shape, I–♭VII–IV–I, each in its own qualities: ♭VII–IV–I falls by
// fourths into home, each chord the IV of the next, and the colour note sits on top (♭7 in ♭VII, then 6 or ♭6).
const CADENCES: Record<Mode, number[][]> = {
  major: [[-12, 0, 4, 7], [-7, 0, 5, 9], [-5, -1, 2, 7], [-12, 0, 4, 7]],
  minor: [[-12, 0, 3, 7], [-7, 0, 5, 8], [-5, -1, 2, 7], [-12, 0, 3, 7]],
  mixolydian: [[-12, 0, 4, 7], [-14, 2, 5, 10], [-7, 0, 5, 9], [-12, 0, 4, 7]],
  dorian: [[-12, 0, 3, 7], [-14, 2, 5, 10], [-7, 0, 5, 9], [-12, 0, 3, 7]],
};
// Aeolian, natural minor's own: i–♭VII–iv–i, no borrowed leading tone (lesson examples only).
const AEOLIAN = [[-12, 0, 3, 7], [-14, 2, 5, 10], [-7, 0, 5, 8], [-12, 0, 3, 7]];
/** The mode's cadence; `natural` (minor only) plays Aeolian's i–♭VII–iv–i instead. */
export function cadence(key: Key, tonicMidi: number, natural = false): NoteEvent[] {
  return (natural && key.mode === 'minor' ? AEOLIAN : CADENCES[key.mode]).flatMap((notes, i) =>
    notes.map((n) => ({ midi: tonicMidi + n, time: i * 0.6, duration: 0.55, velocity: 0.7 })));
}

/** The key's signature, from its spelling (`KEY_SPELLING`: F# is 6 sharps, Db 5 flats); minor and the modes share their parent major's. */
export function keySignature(key: Key): { sharps: number; flats: number } {
  const scale = scaleOf(key);
  return { sharps: scale.filter((n) => n.includes('#')).length, flats: scale.filter((n) => n.includes('b')).length };
}

/** Major keys around the circle of fifths, spelled as `KEY_SPELLING`. */
export const fifthsOrder = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'Db', 'Ab', 'Eb', 'Bb', 'F'] as const;

/**
 * The chord numerals `triad` knows; content validates against this list. Each is an absolute shape, a root above home in
 * major terms (ii on 2 semitones, ♭VII on 10) and a quality: the key's own chords in major plus ♭VII, iv, ♭VI and i
 * borrowed from minor. Only I, IV and V follow the mode (`triad`), so minor's I is its i and its IV is iv.
 */
export const ROMANS = ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°', 'bVII', 'iv', 'bVI', 'i'] as const;
export type Roman = (typeof ROMANS)[number];
export type Quality = 'major' | 'minor' | 'diminished' | 'augmented';
export const QUALITIES: readonly Quality[] = ['major', 'minor', 'diminished', 'augmented'];
/** Third and fifth above the root: major 4+3, minor 3+4, diminished 3+3, augmented 4+4. */
export const QUALITY_INTERVALS: Record<Quality, [number, number]> = { major: [4, 7], minor: [3, 7], diminished: [3, 6], augmented: [4, 8] };
export const ROMAN_ROOT: Record<Roman, number> = { I: 0, ii: 2, iii: 4, IV: 5, V: 7, vi: 9, 'vii°': 11, bVII: 10, iv: 5, bVI: 8, i: 0 };
export const ROMAN_QUALITY: Record<Roman, Quality> = {
  I: 'major', ii: 'minor', iii: 'minor', IV: 'major', V: 'major', vi: 'minor', 'vii°': 'diminished', bVII: 'major', iv: 'minor', bVI: 'major', i: 'minor',
};
/**
 * The numerals that are true chords in each mode: its own (I, IV and V always, as `triad` builds them from the mode)
 * plus the borrowed ones taught. Major: all of them (♭VII, iv, ♭VI and i borrowed from minor). Minor: vii° with the
 * harmonic V's raised 7th, ♭VI, ♭VII. Mixolydian: ii, vi, ♭VII, with iv and i borrowed (not iii or vii°: its 7th is
 * ♭7). Dorian: ii, ♭VII (not iv: Dorian's 6 is natural, so its IV is major).
 */
export const CHORD_ROMANS: Record<Mode, readonly Roman[]> = {
  major: ROMANS,
  minor: ['I', 'IV', 'V', 'vii°', 'bVII', 'iv', 'bVI', 'i'],
  mixolydian: ['I', 'ii', 'IV', 'V', 'vi', 'bVII', 'iv', 'i'],
  dorian: ['I', 'ii', 'IV', 'V', 'bVII', 'i'],
};
const MODAL_INDEX: Partial<Record<Roman, number>> = { I: 0, IV: 3, V: 4 };
/**
 * The chord in root position (`chord`). I, IV and V take their quality from the mode's scale (minor's V
 * is major, harmonic minor); every other numeral is its fixed shape (`ROMAN_ROOT`, `ROMAN_QUALITY`) whatever the mode.
 */
export function triad(key: Key, roman: Roman, tonicMidi: number): number[] {
  const i = MODAL_INDEX[roman];
  if (i === undefined) return chord(tonicMidi, ROMAN_ROOT[roman], ...QUALITY_INTERVALS[ROMAN_QUALITY[roman]]);
  const s = MODE_OFFSETS[key.mode];
  const third = key.mode === 'minor' && roman === 'V' ? 4 : (s[(i + 2) % 7]! - s[i]! + 12) % 12;
  return chord(tonicMidi, s[i]!, third);
}
/** A numeral as shown, with ♭ and its case as it sounds in the mode (minor's I is i, its V stays V): ♭VII, vii°. */
export function romanLabel(r: Roman, mode: Mode = 'major'): string {
  const [, root, third] = triad({ tonic: 0, mode }, r, 60);
  const label = r.replace('b', '♭');
  return third! - root! === 3 ? label.toLowerCase() : label;
}
/** A root-position triad: the root an octave below the tonic, then root, third and fifth above it. */
const chord = (tonicMidi: number, root: number, third: number, fifth = 7) => {
  const bass = tonicMidi - 12 + root;
  return [bass, bass + 12, bass + 12 + third, bass + 12 + fifth];
};
