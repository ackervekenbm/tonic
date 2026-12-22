// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { describe, expect, it } from 'vitest';
import { KEYS, KEY_SPELLING, MAJOR_KEYS, cadence, degreeToMidi, fifthsOrder, keyAccidentals, keyId, keyRelation, keySignature, noteName, scaleOf, stepNames, tonicMidiInRange, triad, type Degree } from '../src/theory';

const C = { tonic: 0, mode: 'major' } as const;
const Fs = { tonic: 6, mode: 'major' } as const;
const DEGREES: Degree[] = ['1', '2', '3', '4', '5', '6', '7'];

describe('theory', () => {
  it('degreeToMidi', () => {
    expect([degreeToMidi(C, '1', 60), degreeToMidi(C, '3', 60), degreeToMidi(C, '5', 60), degreeToMidi(C, '7', 60)]).toEqual([60, 64, 67, 71]);
    expect(degreeToMidi(Fs, '7', 66)).toBe(77);
  });
  it('noteName', () => {
    expect(noteName(77, Fs, 'letter')).toBe('E#');
    expect(noteName(70, { tonic: 5, mode: 'major' }, 'letter')).toBe('Bb');
    expect(noteName(60, C, 'fixed-do')).toBe('do');
    expect(noteName(66, Fs, 'fixed-do')).toBe('fa#');
    expect(noteName(61, { tonic: 1, mode: 'major' }, 'fixed-do')).toBe('reb');
  });
  it('keyId / tonicMidiInRange', () => {
    expect(keyId(Fs)).toBe('F#:major');
    expect(tonicMidiInRange(Fs, 60, 90)).toBe(66);
    expect(tonicMidiInRange(C, 61, 90)).toBe(72);
  });
  it('cadence', () => {
    const ev = cadence(C, 60);
    const times = [0, 0.6, 1.2, 1.8];
    const pcs = [[0, 4, 7], [5, 9, 0], [7, 11, 2], [0, 4, 7]];
    times.forEach((t, i) => {
      const set = new Set(ev.filter((e) => Math.abs(e.time - t) < 1e-9).map((e) => e.midi % 12));
      expect(set).toEqual(new Set(pcs[i]));
    });
    expect(ev.every((e) => e.duration > 0 && e.velocity > 0 && e.velocity <= 1)).toBe(true);
  });
  it('major scale offsets for all keys', () => {
    expect(MAJOR_KEYS).toHaveLength(12);
    const off = [0, 2, 4, 5, 7, 9, 11];
    for (const k of MAJOR_KEYS) for (const [i, d] of DEGREES.entries()) expect(degreeToMidi(k, d, 66) - 66).toBe(off[i]);
  });
});

describe('key signatures and triads', () => {
  const sig = (tonic: number) => keySignature({ tonic: tonic as 0, mode: 'major' });
  it('keySignature', () => {
    expect(sig(0)).toEqual({ sharps: 0, flats: 0 });
    expect(sig(7)).toEqual({ sharps: 1, flats: 0 });
    expect(sig(8)).toEqual({ sharps: 0, flats: 4 });
    expect(sig(6)).toEqual({ sharps: 6, flats: 0 });
    expect(sig(1)).toEqual({ sharps: 0, flats: 5 });
  });
  it('fifthsOrder adds one sharp, or takes away one flat, per step', () => {
    const tonic = (name: string) => Number(Object.entries(KEY_SPELLING).find(([, n]) => n === name)![0]);
    const net = fifthsOrder.map((k) => { const s = sig(tonic(k)); return s.sharps - s.flats; });
    expect(net).toEqual([0, 1, 2, 3, 4, 5, 6, -5, -4, -3, -2, -1]);
  });
  it('triad', () => {
    expect(triad(C, 'V', 60)).toEqual([55, 67, 71, 74]);
    expect(triad(C, 'I', 60)).toEqual([48, 60, 64, 67]);
    expect(triad(C, 'IV', 60)).toEqual([53, 65, 69, 72]);
    // The cadence voice-leads these triads (I, IV, V, I): the same bass, the upper voices regrouped near home.
    const chords = [0, 0.6, 1.2, 1.8].map((t) => cadence(C, 60).filter((e) => Math.abs(e.time - t) < 1e-9).map((e) => e.midi));
    expect(chords).toEqual([[48, 60, 64, 67], [53, 60, 65, 69], [55, 59, 62, 67], [48, 60, 64, 67]]);
    (['I', 'IV', 'V', 'I'] as const).forEach((r, i) => expect(chords[i]![0]).toBe(triad(C, r, 60)[0]));
  });
});

describe('keyRelation', () => {
  const k = (tonic: number, mode: 'major' | 'minor' | 'mixolydian' | 'dorian') => ({ tonic, mode });
  it('relative: a major key and the minor three half steps below, both ways, in all 12 keys', () => {
    for (let t = 0; t < 12; t++) {
      const rel = (t + 9) % 12;
      expect(keyRelation(k(t, 'major'), k(rel, 'minor'))).toBe('relative');
      expect(keyRelation(k(rel, 'minor'), k(t, 'major'))).toBe('relative');
      expect(keyRelation(k(t, 'major'), k(t, 'minor'))).toBe('parallel');
      expect(keyRelation(k(t, 'minor'), k(t, 'major'))).toBe('parallel');
      for (let o = 0; o < 12; o++) {
        if (o !== rel && o !== t) expect(keyRelation(k(t, 'major'), k(o, 'minor'))).toBeNull();
        expect(keyRelation(k(t, 'major'), k(o, 'major'))).toBeNull();
        expect(keyRelation(k(t, 'minor'), k(o, 'minor'))).toBeNull();
      }
    }
    expect(keyRelation(k(9, 'minor'), k(0, 'major'))).toBe('relative'); // A minor, C major
    expect(keyRelation(k(9, 'minor'), k(9, 'major'))).toBe('parallel'); // A minor, A major
  });
  it('modes are neither: G Mixolydian and C major share notes, but are not called relative', () => {
    expect(keyRelation(k(7, 'mixolydian'), k(0, 'major'))).toBeNull();
    expect(keyRelation(k(2, 'dorian'), k(2, 'minor'))).toBeNull();
    expect(keyRelation(k(9, 'major'), k(9, 'mixolydian'))).toBeNull();
  });
});

describe('stepNames', () => {
  it('a step on neighbouring letters, as Notes & keyboard teaches (G down to F#, never G to Gb)', () => {
    expect(stepNames(67, 66)).toEqual(['G', 'F#']);
    expect(stepNames(64, 63)).toEqual(['E', 'D#']);
    expect(stepNames(64, 65)).toEqual(['E', 'F']);
    expect(stepNames(64, 66)).toEqual(['E', 'F#']);
    expect(stepNames(65, 63)).toEqual(['F', 'Eb']);
    expect(stepNames(61, 63)).toEqual(['C#', 'D#']); // a black key: its sharp going up
    expect(stepNames(61, 60)).toEqual(['Db', 'C']); // its flat going down
    expect(stepNames(70, 72)).toEqual(['Bb', 'C']); // the plainer pair, not A# to B#
    expect(stepNames(66, 64)).toEqual(['F#', 'E']); // not Gb to Fb
  });
});

it('spells every key of every mode, and counts any key\'s sharps or flats', () => {
  expect(Object.fromEntries(Object.entries(KEYS).map(([mode, keys]) => [mode, keys.map((k) => scaleOf(k).join(' '))]))).toMatchInlineSnapshot(`
    {
      "dorian": [
        "C D Eb F G A Bb",
        "C# D# E F# G# A# B",
        "D E F G A B C",
        "Eb F Gb Ab Bb C Db",
        "E F# G A B C# D",
        "F G Ab Bb C D Eb",
        "F# G# A B C# D# E",
        "G A Bb C D E F",
        "G# A# B C# D# E# F#",
        "A B C D E F# G",
        "Bb C Db Eb F G Ab",
        "B C# D E F# G# A",
      ],
      "major": [
        "C D E F G A B",
        "Db Eb F Gb Ab Bb C",
        "D E F# G A B C#",
        "Eb F G Ab Bb C D",
        "E F# G# A B C# D#",
        "F G A Bb C D E",
        "F# G# A# B C# D# E#",
        "G A B C D E F#",
        "Ab Bb C Db Eb F G",
        "A B C# D E F# G#",
        "Bb C D Eb F G A",
        "B C# D# E F# G# A#",
      ],
      "minor": [
        "C D Eb F G Ab Bb",
        "C# D# E F# G# A B",
        "D E F G A Bb C",
        "Eb F Gb Ab Bb Cb Db",
        "E F# G A B C D",
        "F G Ab Bb C Db Eb",
        "F# G# A B C# D E",
        "G A Bb C D Eb F",
        "G# A# B C# D# E F#",
        "A B C D E F G",
        "Bb C Db Eb F Gb Ab",
        "B C# D E F# G A",
      ],
      "mixolydian": [
        "C D E F G A Bb",
        "C# D# E# F# G# A# B",
        "D E F# G A B C",
        "Eb F G Ab Bb C Db",
        "E F# G# A B C# D",
        "F G A Bb C D Eb",
        "F# G# A# B C# D# E",
        "G A B C D E F",
        "Ab Bb C Db Eb F Gb",
        "A B C# D E F# G",
        "Bb C D Eb F G Ab",
        "B C# D# E F# G# A",
      ],
    }
  `);
  const names = [...'CDEFGAB'].flatMap((l) => [`${l}b`, l, `${l}#`]);
  expect((['major', 'minor'] as const).map((m) => names.map((n) => `${n} ${keyAccidentals(n, m)}`).join(', '))).toMatchInlineSnapshot(`
    [
      "Cb 7, C 0, C# 7, Db 5, D 2, D# 9, Eb 3, E 4, E# 11, Fb 8, F 1, F# 6, Gb 6, G 1, G# 8, Ab 4, A 3, A# 10, Bb 2, B 5, B# 12",
      "Cb 10, C 3, C# 4, Db 8, D 1, D# 6, Eb 6, E 1, E# 8, Fb 11, F 4, F# 3, Gb 9, G 2, G# 5, Ab 7, A 0, A# 7, Bb 5, B 2, B# 9",
    ]
  `);
});
