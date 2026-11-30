// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { describe, expect, it } from 'vitest';
import {
  generate, keyAccidentals, KIND_REGISTRY, MODULATION_MOVES, modulationMaterial, modulationNames, modulationTarget, ROMAN_ROOT,
  type ModulationMove, type ModulationParams, type ModulationQuestion, type PitchClass,
} from '../src';

const params = (p: Partial<ModulationParams> = {}): ModulationParams =>
  ({ moves: [...MODULATION_MOVES], bpm: [70, 120], style: 'pop', timbres: ['piano', 'synth'], ...p });
const gen = (p: ModulationParams, seed: number) => generate({ id: 'mod', kind: 'modulation', params: p }, seed) as ModulationQuestion;
const seeds = Array.from({ length: 300 }, (_, s) => s);
const barOf = (q: ModulationQuestion, time: number) => Math.floor((time * q.bpm) / 240 + 1e-9);
const pc = (m: number) => ((m % 12) + 12) % 12;

describe('modulation', () => {
  it('each move lands on the right new home and mode', () => {
    const c = { tonic: 0, mode: 'major' } as const;
    expect(modulationTarget(c, 60, 'up-half')).toEqual({ key: { tonic: 1, mode: 'major' }, tonicMidi: 61 });
    expect(modulationTarget(c, 60, 'up-whole')).toEqual({ key: { tonic: 2, mode: 'major' }, tonicMidi: 62 });
    expect(modulationTarget(c, 60, 'to-relative-minor')).toEqual({ key: { tonic: 9, mode: 'minor' }, tonicMidi: 57 });
    expect(modulationTarget(c, 60, 'up-fourth')).toEqual({ key: { tonic: 5, mode: 'major' }, tonicMidi: 65 });
    expect(modulationTarget({ tonic: 11, mode: 'major' }, 59, 'up-half').key.tonic).toBe(0);
    expect(modulationTarget({ tonic: 1, mode: 'major' }, 61, 'to-relative-minor').key.tonic).toBe(10);
  });

  it('every move is asked; skill modulation.<move>; a major first key; all in the prompt, ending in bar 8', () => {
    const many = seeds.map((s) => gen(params(), s));
    expect(new Set(many.map((q) => q.answer))).toEqual(new Set(MODULATION_MOVES));
    for (const q of many) {
      expect(q.skillIds).toEqual([`modulation.${q.answer}`]);
      expect(q.key.mode).toBe('major');
      expect(q.context).toEqual([]);
      expect(q.prompt).toEqual(modulationMaterial(q, q.answer));
      expect(barOf(q, q.prompt.at(-1)!.time)).toBe(7);
      expect(Math.max(...q.prompt.map((e) => e.time + e.duration))).toBeLessThanOrEqual((8 * 240) / q.bpm + 1e-9);
      expect(q.prompt.some((e) => e.part === 'melody')).toBe(false);
    }
    expect(KIND_REGISTRY.modulation.skills(params({ moves: ['up-whole', 'to-relative-minor'] }))).toEqual(['modulation.up-whole', 'modulation.to-relative-minor']);
    expect(KIND_REGISTRY.modulation.testOut).toBeUndefined();
    expect(KIND_REGISTRY.modulation.selfGraded).toBeUndefined();
    expect(gen(params({ moves: ['to-relative-minor', 'up-whole'] }), 1).choices).toEqual(['up-whole', 'to-relative-minor']);
  });

  it('both halves are a cadence, I–IV–V–I in the old key then in the new one (i–iv–V–i in minor), bass on the roots', () => {
    for (const s of seeds.slice(0, 40)) {
      const q = gen(params({ style: s % 2 ? 'ballad' : 'pop' }), s);
      const to = modulationTarget(q.key, q.tonicMidi, q.answer);
      for (const e of q.prompt.filter((e) => e.part === 'bass')) {
        const bar = barOf(q, e.time), key = bar < 4 ? q.key : to.key;
        expect(pc(e.midi)).toBe(pc(key.tonic + ROMAN_ROOT[(['I', 'IV', 'V', 'I'] as const)[bar % 4]!]));
      }
      // The new key's home chord (bar 8) and V (bar 7): minor third in the relative minor, major otherwise; V always major.
      const chordAt = (bar: number) => [...new Set(q.prompt.filter((e) => e.part === 'chords' && barOf(q, e.time) === bar).map((e) => pc(e.midi - to.key.tonic)))].sort((a, b) => a - b);
      expect(chordAt(7)).toEqual(q.answer === 'to-relative-minor' ? [0, 3, 7] : [0, 4, 7]);
      expect(chordAt(6)).toEqual([2, 5, 7, 11]); // V7: the new key's 4 is its ♭7
    }
  });

  it('the new key\'s V is a dominant seventh in every move; up a fourth from C sounds B♭ in two bars', () => {
    const q = { ...gen(params(), 1), key: { tonic: 0, mode: 'major' } as const, tonicMidi: 60, bpm: 120 };
    const barOf2 = (t: number) => Math.floor(t / 2 + 1e-9);
    for (const m of MODULATION_MOVES) {
      const to = modulationTarget(q.key, q.tonicMidi, m);
      const v = modulationMaterial(q, m).filter((e) => e.part === 'chords' && barOf2(e.time) === 6 && e.time === 12);
      expect(v.map((e) => e.midi).sort((a, b) => a - b)).toEqual([to.tonicMidi - 1, to.tonicMidi + 2, to.tonicMidi + 5, to.tonicMidi + 7]); // close voicing: 7, 2, 4 and 5
    }
    const bflat = modulationMaterial(q, 'up-fourth').filter((e) => e.part === 'chords' && pc(e.midi) === 10).map((e) => barOf2(e.time));
    expect([...new Set(bflat)]).toEqual([5, 6]); // IV (B♭ major) and V7 (C7) of F
  });

  it('every move takes the same time with the same drums; tempo and key are drawn apart from the answer', () => {
    for (const s of seeds.slice(0, 40)) {
      const q = gen(params(), s);
      const drums = (m: (typeof MODULATION_MOVES)[number]) => modulationMaterial(q, m).filter((e) => e.voice);
      const ends = (m: (typeof MODULATION_MOVES)[number]) => Math.max(...modulationMaterial(q, m).map((e) => e.time + e.duration));
      const onsets = (m: (typeof MODULATION_MOVES)[number]) => modulationMaterial(q, m).map((e) => [e.time, e.duration, e.part ?? e.voice]);
      for (const m of MODULATION_MOVES) {
        expect(drums(m)).toEqual(drums(q.answer));
        expect(ends(m)).toBeCloseTo(ends(q.answer));
        expect(onsets(m)).toEqual(onsets(q.answer));
      }
    }
    const many = seeds.map((s) => gen(params(), s));
    for (const m of MODULATION_MOVES) {
      const mine = many.filter((q) => q.answer === m);
      expect(Math.min(...mine.map((q) => q.bpm))).toBeLessThan(85);
      expect(Math.max(...mine.map((q) => q.bpm))).toBeGreaterThan(105);
      expect(new Set(mine.map((q) => q.key.tonic)).size).toBeGreaterThan(6);
    }
  });

  it('grades the move; piano staging gives the same question', () => {
    const q = gen(params(), 5);
    expect(KIND_REGISTRY.modulation.grade(q, q.answer)).toBe(true);
    expect(KIND_REGISTRY.modulation.grade(q, MODULATION_MOVES.find((m) => m !== q.answer)!)).toBe(false);
    for (const s of seeds.slice(0, 20)) {
      const a = gen(params(), s), b = gen(params({ timbres: ['piano'] }), s);
      expect([b.answer, b.key, b.bpm]).toEqual([a.answer, a.key, a.bpm]);
    }
  });
});

describe('modulation key names', () => {
  const name = (tonic: PitchClass, move: ModulationMove) => modulationNames({ tonic, mode: 'major' }, move).join(' to ');
  it('the new key on the letter the interval reaches', () => {
    expect(name(5, 'up-whole')).toBe('F to G');
    expect(name(11, 'to-relative-minor')).toBe('B to G#');
    expect(name(1, 'to-relative-minor')).toBe('Db to Bb');
    expect(name(6, 'up-fourth')).toBe('F# to B');
    expect(name(4, 'up-half')).toBe('E to F');
  });
  it('a half step keeps to keys the course shows (six at most), else each key keeps its usual name', () => {
    expect(name(1, 'up-half')).toBe('Db to D'); // not Db to Ebb, nor C# (7 sharps) to D
    expect(name(10, 'up-half')).toBe('Bb to B'); // not Bb to Cb (7 flats)
    expect(name(8, 'up-half')).toBe('Ab to A'); // Bbb and G# major are no keys
  });
  it('other moves always move the letter by their interval, up to seven sharps or flats; past that the first key takes its other name', () => {
    expect(name(11, 'up-whole')).toBe('B to C#'); // not B to Db, which skips a letter
    expect(name(6, 'up-whole')).toBe('Gb to Ab'); // not F# to G# (8 sharps), nor F# to Ab
    const letters = 'CDEFGAB';
    const steps: Record<ModulationMove, number> = { 'up-half': 1, 'up-whole': 1, 'to-relative-minor': -2, 'up-fourth': 3 };
    for (const tonic of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const)
      for (const move of MODULATION_MOVES) {
        const [a, b] = modulationNames({ tonic, mode: 'major' }, move);
        const most = move === 'up-half' ? 6 : 7;
        expect(keyAccidentals(a, 'major')).toBeLessThanOrEqual(most);
        expect(keyAccidentals(b, move === 'to-relative-minor' ? 'minor' : 'major')).toBeLessThanOrEqual(most);
        if (move !== 'up-half') expect((letters.indexOf(b[0]!) - letters.indexOf(a[0]!) + 7) % 7).toBe((steps[move] + 7) % 7);
      }
  });
});
