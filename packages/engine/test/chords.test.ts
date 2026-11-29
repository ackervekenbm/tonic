// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  CHORD_ROMANS, MODE_OFFSETS, cadence, chordSkill, generate, KIND_REGISTRY, modeMaterial, QUALITY_INTERVALS, romanLabel, ROMANS, triad, triadNotes,
  type ChordIdQuestion, type Key, type ModeIdQuestion, type TriadQualityQuestion,
} from '../src';

const C: Key = { tonic: 0, mode: 'major' };
// Intervals above the root (triad()[1]) of the upper three notes.
const shape = (notes: number[]) => notes.slice(1).map((m) => m - notes[1]!);

describe('triads', () => {
  it('major 4+3, minor 3+4, diminished 3+3, augmented 4+4', () => {
    expect(QUALITY_INTERVALS).toEqual({ major: [4, 7], minor: [3, 7], diminished: [3, 6], augmented: [4, 8] });
    for (const [q, [third, fifth]] of Object.entries(QUALITY_INTERVALS)) {
      const notes = triadNotes(60, q as keyof typeof QUALITY_INTERVALS);
      // Arpeggiated root, third, fifth 0.4 s apart, then the block with the bass an octave below.
      expect(notes.slice(0, 3).map((e) => [e.midi, e.time])).toEqual([[60, 0], [60 + third, 0.4], [60 + fifth, 0.8]]);
      expect(notes.slice(3).map((e) => e.midi)).toEqual([48, 60, 60 + third, 60 + fifth]);
      expect(new Set(notes.slice(3).map((e) => e.time)).size).toBe(1);
      expect(notes[3]!.duration).toBe(1.2);
    }
  });

  it('every numeral in C: diatonic in major plus borrowed ♭VII, iv, ♭VI and i', () => {
    const roots = { I: 0, ii: 2, iii: 4, IV: 5, V: 7, vi: 9, 'vii°': 11, bVII: 10, iv: 5, bVI: 8, i: 0 };
    const shapes = { I: [0, 4, 7], ii: [0, 3, 7], iii: [0, 3, 7], IV: [0, 4, 7], V: [0, 4, 7], vi: [0, 3, 7], 'vii°': [0, 3, 6], bVII: [0, 4, 7], iv: [0, 3, 7], bVI: [0, 4, 7], i: [0, 3, 7] };
    for (const r of ROMANS) {
      const t = triad(C, r, 60);
      expect(t[0]).toBe(48 + roots[r]);
      expect(t[1]).toBe(t[0]! + 12);
      expect(shape(t)).toEqual(shapes[r]);
    }
  });

  it('only I, IV and V follow the mode; the others keep their shape in every mode', () => {
    const Am: Key = { tonic: 9, mode: 'minor' };
    expect(triad(Am, 'I', 57)).toEqual(triad(Am, 'i', 57));
    expect(triad(Am, 'IV', 57)).toEqual(triad(Am, 'iv', 57));
    expect(shape(triad(Am, 'V', 57))).toEqual([0, 4, 7]);
    for (const mode of ['minor', 'mixolydian', 'dorian'] as const)
      for (const r of ['ii', 'iii', 'vi', 'vii°', 'bVII', 'bVI', 'iv', 'i'] as const) expect(triad({ tonic: 0, mode }, r, 60)).toEqual(triad(C, r, 60));
  });

  it('romanLabel: real glyphs, the case as the chord sounds in the mode', () => {
    expect(ROMANS.map((r) => romanLabel(r))).toEqual(['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°', '♭VII', 'iv', '♭VI', 'i']);
    expect(['I', 'IV', 'V', 'bVI', 'bVII'].map((r) => romanLabel(r as 'I', 'minor'))).toEqual(['i', 'iv', 'V', '♭VI', '♭VII']);
    expect(romanLabel('V', 'mixolydian')).toBe('v');
    expect(romanLabel('IV', 'dorian')).toBe('IV');
  });
});

describe('CHORD_ROMANS', () => {
  // Chords allowed outside the mode's own scale: major's borrowed-from-minor four, minor's harmonic raised 7th, Mixolydian's borrowed iv and i.
  const borrowed = { major: ['bVII', 'iv', 'bVI', 'i'], minor: ['V', 'vii°'], mixolydian: ['iv', 'i'], dorian: [] } as Record<string, string[]>;
  it('every listed chord in every mode is in its scale or listed as borrowed; I, IV and V in every mode', () => {
    for (const [mode, romans] of Object.entries(CHORD_ROMANS) as [keyof typeof CHORD_ROMANS, readonly (typeof ROMANS)[number][]][]) {
      expect(romans).toEqual(expect.arrayContaining(['I', 'IV', 'V']));
      for (const r of romans) {
        const inScale = triad({ tonic: 0, mode }, r, 60).every((m) => MODE_OFFSETS[mode].includes(((m % 12) + 12) % 12));
        expect(inScale || borrowed[mode]!.includes(r), `${r} in ${mode}`).toBe(true);
      }
    }
    expect(CHORD_ROMANS.major).toEqual(ROMANS);
  });
});

describe('chord skills', () => {
  it('lower case, a flat as b, ° dropped; i and iv apart from I and IV where those are major', () => {
    expect(['I', 'IV', 'V'].map((r) => chordSkill(r as 'I'))).toEqual(['chord.i.major', 'chord.iv.major', 'chord.v.major']);
    expect(chordSkill('vi')).toBe('chord.vi.major');
    expect(chordSkill('bVII')).toBe('chord.bvii.major');
    expect(chordSkill('vii°')).toBe('chord.vii.major');
    expect(chordSkill('iv', 'minor')).toBe('chord.iv.minor');
    expect(chordSkill('i', 'minor')).toBe('chord.i.minor');
    expect(chordSkill('I', 'minor')).toBe('chord.i.minor'); // minor's I is its i
    expect(chordSkill('iv')).toBe('chord.iv-minor.major');
    expect(chordSkill('i', 'mixolydian')).toBe('chord.i-minor.mixolydian');
    expect(chordSkill('iv', 'dorian')).toBe('chord.iv-minor.dorian');
    expect(new Set(ROMANS.map((r) => chordSkill(r))).size).toBe(ROMANS.length);
    expect(KIND_REGISTRY['chord-id'].skills({ chords: ['i', 'iv', 'V', 'bVI', 'bVII'], mode: 'minor' })).toEqual(['chord.i.minor', 'chord.iv.minor', 'chord.v.minor', 'chord.bvi.minor', 'chord.bvii.minor']);
  });
});

describe('chord-id, widened', () => {
  const gen = (params: object, seed: number) => generate({ id: 'ch', kind: 'chord-id', params: { register: [48, 76], timbres: ['piano'], ...params } }, seed) as ChordIdQuestion;

  it('the old I/IV/V major template asks exactly what it asked before (same seeds, same questions)', () => {
    const qs = Array.from({ length: 100 }, (_, s) =>
      generate({ id: 'chord-i-iv-v', kind: 'chord-id', params: { chords: ['I', 'IV', 'V'], register: [48, 76], timbres: ['piano', 'synth', 'organ', 'pluck'] } }, s));
    // Hash of the same 100 questions, without the cadence (context, voice-led in v2) and the version, from before v2
    // (4fe3d4d); that code hashed them in full to f67d2095… before the widening (eced08b).
    const asked = qs.map((q) => Object.fromEntries(Object.entries(q).filter(([k]) => k !== 'context' && k !== 'generatorVersion')));
    expect(createHash('sha256').update(JSON.stringify(asked)).digest('hex')).toBe('cf3ba0ac0ed99e2fe2fdc5a79fba095496a7ff7c27c14d52da5297d02631d192');
  });

  it('ii, iii and vi in major play minor triads', () => {
    for (let s = 0; s < 60; s++) {
      const q = gen({ chords: ['ii', 'iii', 'vi'] }, s);
      expect(shape(q.prompt.map((e) => e.midi))).toEqual([0, 3, 7]);
      expect(q.prompt.map((e) => e.midi)).toEqual(triad(q.key, q.answer, q.tonicMidi));
    }
  });

  it('in a mode: that mode\'s keys and cadence, choices in numeral order, skills by mode', () => {
    const many = Array.from({ length: 100 }, (_, s) => gen({ chords: ['bVII', 'i', 'iv', 'V', 'bVI'], mode: 'minor' }, s));
    for (const q of many) {
      expect(q.key.mode).toBe('minor');
      expect(q.context).toEqual(cadence(q.key, q.tonicMidi));
      expect(q.choices).toEqual(['V', 'bVII', 'iv', 'bVI', 'i']);
      expect(q.skillIds).toEqual([chordSkill(q.answer, 'minor')]);
      expect(q.params.skillOf[q.answer]).toBe(q.skillIds[0]);
    }
    expect(new Set(many.map((q) => q.answer)).size).toBe(5);
  });
});

describe('triad-quality', () => {
  const params = { qualities: ['major', 'minor', 'diminished', 'augmented'], register: [48, 72], timbres: ['piano', 'synth'] };
  const gen = (seed: number, p: object = params) => generate({ id: 'tq', kind: 'triad-quality', params: p }, seed) as TriadQualityQuestion;

  it('no key context: no cadence, no tonic; one triad from a random root in the register; the answer is its quality', () => {
    const many = Array.from({ length: 200 }, (_, s) => gen(s));
    for (const q of many) {
      expect(q.context).toEqual([]);
      expect(q.tonicMidi).toBeNull();
      expect(q.prompt).toEqual(triadNotes(q.root, q.answer));
      expect(Math.max(...q.prompt.map((e) => e.midi))).toBeLessThanOrEqual(72);
      expect(q.root).toBeGreaterThanOrEqual(48);
      expect(q.skillIds).toEqual([`triad.${q.answer}`]);
      expect(q.choices).toEqual(['major', 'minor', 'diminished', 'augmented']);
    }
    expect(new Set(many.map((q) => q.answer)).size).toBe(4);
    expect(new Set(many.map((q) => q.root)).size).toBeGreaterThan(8);
    expect(gen(1, { ...params, qualities: ['minor', 'major'] }).choices).toEqual(['major', 'minor']);
  });

  it('grades the quality; skills per quality', () => {
    const q = gen(3);
    expect(KIND_REGISTRY['triad-quality'].grade(q, q.answer)).toBe(true);
    expect(KIND_REGISTRY['triad-quality'].grade(q, q.answer === 'major' ? 'minor' : 'major')).toBe(false);
    expect(KIND_REGISTRY['triad-quality'].skills(params)).toEqual(['triad.major', 'triad.minor', 'triad.diminished', 'triad.augmented']);
  });
});

describe('mode-id arrangement loops', () => {
  const q = (mode: 'major' | 'mixolydian' | 'dorian'): Parameters<typeof modeMaterial>[0] =>
    ({ params: { modes: ['major', mode], material: 'arrangement', register: [48, 76], timbres: ['piano'] }, key: { tonic: 0, mode }, tonicMidi: 60, phrase: null, seed: 5, timbre: 'piano' }) as Pick<ModeIdQuestion, 'params' | 'key' | 'tonicMidi' | 'phrase' | 'seed' | 'timbre'>;

  it('Mixolydian plays I–♭VII–IV–I and Dorian i–IV–i–IV, with the same events at the same times as major', () => {
    const times = (mode: 'major' | 'mixolydian' | 'dorian') => modeMaterial(q('major'), mode).map((e) => [e.time, e.duration, e.part ?? e.voice]);
    expect(times('mixolydian')).toEqual(times('major'));
    expect(times('dorian')).toEqual(times('major'));
    // Pop bass: two notes a bar, so every other one is a bar's root.
    const roots = (mode: 'mixolydian' | 'dorian') => modeMaterial(q(mode), mode).filter((e) => e.part === 'bass').map((e) => e.midi % 12).filter((_, i) => i % 2 === 0);
    expect(roots('mixolydian')).toEqual([0, 10, 5, 0]);
    expect(roots('dorian')).toEqual([0, 5, 0, 5]);
  });

  it('Mixolydian has its own melody, in the same rhythm', () => {
    const melody = (mode: 'major' | 'mixolydian') => modeMaterial(q(mode), mode).filter((e) => e.part === 'melody');
    expect(melody('mixolydian').map((e) => (e.midi - 72 + 12) % 12)).toEqual([0, 4, 7, 4, 5, 10, 5, 2, 9, 5, 0, 5, 4, 2, 10, 0]);
    expect(melody('mixolydian').map((e) => [e.time, e.duration])).toEqual(melody('major').map((e) => [e.time, e.duration]));
  });
});
