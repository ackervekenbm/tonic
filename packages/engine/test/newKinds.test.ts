// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import type { AttemptRecord } from '@tonic/shared';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  bassHome, cadence, degreeToMidi, DEGREE_ID_GENERATOR_VERSION, promptTonic, fifthsOrder, generate, generateDegreeId, KEY_SPELLING, keySignature, KIND_REGISTRY, masteryOf, MINOR_SPELLING, minorFifthsOrder, PC_NAMES, resolution, triad,
  type ChordIdParams, type CompareParams, type DegreeIdParams, type KeySignatureParams, type NoteNameParams, type StepSizeParams,
} from '../src';

const seeds = Array.from({ length: 200 }, (_, i) => i);

describe('compare', () => {
  const params: CompareParams = { intervals: [2, 7], register: [48, 72], timbres: ['piano', 'synth'] };
  const gen = (seed: number) => generate({ id: 'cmp', kind: 'compare', params }, seed);
  it('the answer is the direction of the second note, within the interval range and register', () => {
    for (const s of seeds) {
      const q = gen(s);
      const [a, b] = q.prompt.map((e) => e.midi) as [number, number];
      expect(q.answer).toBe(b > a ? 'higher' : 'lower');
      expect(Math.abs(b - a)).toBeGreaterThanOrEqual(2);
      expect(Math.abs(b - a)).toBeLessThanOrEqual(7);
      for (const m of [a, b]) expect(m >= 48 && m <= 72).toBe(true);
      expect(q.prompt[1]!.time - q.prompt[0]!.time).toBeCloseTo(0.9);
      expect(q.context).toEqual([]);
      expect(q.key!.tonic).toBe(a % 12);
      expect(q.skillIds).toEqual(['pitch.direction']);
    }
    expect(new Set(seeds.map((s) => gen(s).answer)).size).toBe(2);
  });
  it('grades', () => {
    const q = gen(1);
    expect(KIND_REGISTRY.compare.grade(q, q.answer)).toBe(true);
    expect(KIND_REGISTRY.compare.grade(q, q.answer === 'higher' ? 'lower' : 'higher')).toBe(false);
  });
});

describe('step-size', () => {
  const params: StepSizeParams = { register: [48, 72], timbres: ['piano'] };
  const gen = (seed: number) => generate({ id: 'step', kind: 'step-size', params }, seed);
  it('a half or whole step, matching the answer and its skill', () => {
    for (const s of seeds) {
      const q = gen(s);
      const d = Math.abs(q.prompt[1]!.midi - q.prompt[0]!.midi);
      expect(q.answer).toBe(d === 1 ? 'half' : d === 2 ? 'whole' : 'neither');
      expect(q.skillIds).toEqual([`step.${q.answer}`]);
      for (const e of q.prompt) expect(e.midi >= 48 && e.midi <= 72).toBe(true);
    }
    expect(new Set(seeds.map((s) => Math.sign(gen(s).prompt[1]!.midi - gen(s).prompt[0]!.midi))).size).toBe(2);
  });
  it('a wrong answer also counts against the chosen step', () => {
    const q = gen(3);
    const wrong = q.answer === 'half' ? 'whole' : 'half';
    const a = { skillIds: q.skillIds, params: { ...q.params }, answer: wrong, correct: false, key: 'C:major', timbre: 'piano', clientTs: '2026-01-01T00:00:00Z', id: 'x' } as unknown as AttemptRecord;
    expect(masteryOf([a], `step.${wrong}`).trials).toBe(1);
    expect(masteryOf([{ ...a, correct: true, answer: q.answer }], `step.${wrong}`).trials).toBe(0);
  });
});

describe('note-name', () => {
  const gen = (params: NoteNameParams, seed: number) => generate({ id: 'nn', kind: 'note-name', params }, seed);
  it('naturals never mark a black key; four distinct choices with the answer', () => {
    for (const set of ['naturals', 'accidentals'] as const)
      for (const s of seeds) {
        const q = gen({ set, range: [48, 71] }, s);
        if (q.kind !== 'note-name') throw new Error('kind');
        expect(PC_NAMES[q.midi % 12]).toBe(q.answer);
        expect(q.answer.includes('/')).toBe(set === 'accidentals');
        expect(new Set(q.choices).size).toBe(4);
        expect(q.choices).toContain(q.answer);
        for (const c of q.choices) expect(c.includes('/')).toBe(set === 'accidentals');
        expect(q.midi >= 48 && q.midi <= 71).toBe(true);
        expect(q).toMatchObject({ key: null, timbre: null, tonicMidi: null, prompt: [], context: [], skillIds: [`notes.${set}`] });
      }
  });
});

describe('skills()', () => {
  it('lists what each kind can ask', () => {
    expect(KIND_REGISTRY['degree-id'].skills({ degrees: ['1', '5'] })).toEqual(['degree.1.major', 'degree.5.major']);
    expect(KIND_REGISTRY['step-size'].skills({})).toEqual(['step.half', 'step.whole']);
    expect(KIND_REGISTRY['note-name'].skills({ set: 'accidentals' })).toEqual(['notes.accidentals']);
    expect(KIND_REGISTRY['degree-id'].skills({ degrees: ['1', '5'], voice: 'bass' })).toEqual(['bass.1.major', 'bass.5.major']);
    expect(KIND_REGISTRY['chord-id'].skills({ chords: ['I', 'V'] })).toEqual(['chord.i.major', 'chord.v.major']);
    expect(KIND_REGISTRY['key-signature'].skills({ keys: 'all' })).toEqual(['theory.key-signatures']);
  });
});

describe('chord-id', () => {
  const params: ChordIdParams = { chords: ['I', 'IV', 'V'], register: [48, 72], timbres: ['piano', 'synth'] };
  const gen = (seed: number, p: ChordIdParams = params) => generate({ id: 'chords', kind: 'chord-id', params: p }, seed);
  it('the cadence, then the answer\'s triad held 1.2 s; answers spread over `chords`', () => {
    const many = Array.from({ length: 300 }, (_, s) => gen(s));
    for (const q of many) {
      if (q.kind !== 'chord-id') throw new Error('kind');
      expect(q.context).toEqual(cadence(q.key, q.tonicMidi));
      expect(q.prompt.map((e) => e.midi)).toEqual(triad(q.key, q.answer, q.tonicMidi));
      expect(new Set(q.prompt.map((e) => e.time)).size).toBe(1);
      expect(q.prompt[0]!.duration).toBe(1.2);
      expect(q.skillIds).toEqual([`chord.${q.answer.toLowerCase()}.major`]);
      expect(q.choices).toEqual(['I', 'IV', 'V']);
    }
    expect(new Set(many.map((q) => q.answer))).toEqual(new Set(['I', 'IV', 'V']));
    expect(new Set(Array.from({ length: 50 }, (_, s) => gen(s, { ...params, chords: ['I', 'V'] }).answer))).toEqual(new Set(['I', 'V']));
  });
  it('a wrong answer also counts against the chosen chord', () => {
    const q = gen(3);
    const wrong = q.answer === 'I' ? 'V' : 'I';
    const a = { skillIds: q.skillIds, params: { ...q.params }, answer: wrong, correct: false } as unknown as AttemptRecord;
    expect(masteryOf([{ ...a, key: 'C:major', timbre: 'piano', clientTs: '2026-01-01T00:00:00Z', id: 'x' }], `chord.${wrong.toLowerCase()}.major`).trials).toBe(1);
    expect(KIND_REGISTRY['chord-id'].grade(q, q.answer)).toBe(true);
    expect(KIND_REGISTRY['chord-id'].grade(q, wrong)).toBe(false);
  });
});

describe('key-signature', () => {
  const gen = (seed: number) => generate({ id: 'sigs', kind: 'key-signature', params: { keys: 'all' } satisfies KeySignatureParams }, seed);
  it('a signature and four distinct keys, one of them its key; every key appears', () => {
    const many = Array.from({ length: 200 }, (_, s) => gen(s));
    for (const q of many) {
      if (q.kind !== 'key-signature') throw new Error('kind');
      const tonic = Number(Object.entries(KEY_SPELLING).find(([, n]) => n === q.answer)![0]) as 0;
      expect({ sharps: q.sharps, flats: q.flats }).toEqual(keySignature({ tonic, mode: 'major' }));
      expect(new Set(q.choices).size).toBe(4);
      expect(q.choices).toContain(q.answer);
      for (const c of q.choices) expect(fifthsOrder).toContain(c);
      expect(q).toMatchObject({ key: null, timbre: null, tonicMidi: null, prompt: [], context: [], skillIds: ['theory.key-signatures'] });
    }
    expect(new Set(many.map((q) => q.answer)).size).toBe(12);
  });
  it('without a mode, the output is the stored v2 output', () => {
    const stored = JSON.parse(readFileSync(new URL('./fixtures/key-signature-v1.json', import.meta.url), 'utf8')) as unknown[];
    expect(stored.map((_, s) => generate({ id: 'key-sig-all', kind: 'key-signature', params: { keys: 'all' } }, s))).toEqual(stored);
  });
  it('minor: the signature of a minor key, four minor keys to choose from, its own theory skill', () => {
    const many = Array.from({ length: 200 }, (_, s) => generate({ id: 'sigs', kind: 'key-signature', params: { keys: 'all', mode: 'minor' } satisfies KeySignatureParams }, s));
    for (const q of many) {
      if (q.kind !== 'key-signature') throw new Error('kind');
      const tonic = Number(Object.entries(MINOR_SPELLING).find(([, n]) => n === q.answer)![0]) as 0;
      expect({ sharps: q.sharps, flats: q.flats }).toEqual(keySignature({ tonic, mode: 'minor' }));
      expect(new Set(q.choices).size).toBe(4);
      expect(q.choices).toContain(q.answer);
      for (const c of q.choices) expect(minorFifthsOrder).toContain(c);
      expect(q.skillIds).toEqual(['theory.key-signatures.minor']);
    }
    expect(new Set(many.map((q) => q.answer)).size).toBe(12);
    // The relative minor of each major key in `fifthsOrder`: same place on the circle, same signature.
    minorFifthsOrder.forEach((m, i) => expect((MINOR_SPELLING as Record<number, string>)[(Number(Object.entries(KEY_SPELLING).find(([, n]) => n === fifthsOrder[i])![0]) + 9) % 12]).toBe(m));
    expect(KIND_REGISTRY['key-signature'].skills({ keys: 'all', mode: 'minor' })).toEqual(['theory.key-signatures.minor']);
  });
});

describe('degree-id voice', () => {
  const base: DegreeIdParams = { mode: 'major', degrees: ['1', '2', '3', '4', '5', '6', '7'], timbres: ['piano', 'synth', 'organ', 'pluck'], register: [48, 72] };
  it('without a voice, the output is the stored v2 output', () => {
    const stored = JSON.parse(readFileSync(new URL('./fixtures/degree-id-v2.json', import.meta.url), 'utf8')) as unknown[];
    expect(DEGREE_ID_GENERATOR_VERSION).toBe(2);
    expect(stored.map((_, s) => generateDegreeId('deg-all', base, s))).toEqual(stored);
    expect(stored.map((_, s) => ({ ...generateDegreeId('deg-all', { ...base, voice: 'melody' }, s), params: base }))).toEqual(stored);
  });
  it('bass: the same question from a bass home in MIDI 40–51, between the cadence\'s bass and its chords, resolving there; bass skills', () => {
    for (let s = 0; s < 100; s++) {
      const q = generateDegreeId('deg-bass', { ...base, voice: 'bass' }, s);
      const melody = generateDegreeId('deg-all', base, s);
      const midi = q.prompt[0]!.midi;
      const home = promptTonic(q);
      expect(home >= 40 && home <= 51).toBe(true);
      expect(Math.abs(home - q.tonicMidi) % 12).toBe(0);
      expect(home).toBeGreaterThanOrEqual(Math.min(...q.context.map((e) => e.midi)));
      expect(home).toBeLessThanOrEqual(q.tonicMidi);
      expect(midi - home).toBe(degreeToMidi(q.key, q.answer, 0));
      expect((melody.prompt[0]!.midi - midi) % 12).toBe(0);
      expect({ answer: q.answer, key: q.key, context: q.context }).toEqual({ answer: melody.answer, key: melody.key, context: melody.context });
      expect(q.skillIds).toEqual([`bass.${q.answer}.major`]);
      expect(resolution(q, q.answer)[0]!.midi).toBe(midi);
      for (const e of resolution(q, '7')) expect(e.midi >= 40 && e.midi <= 63).toBe(true);
    }
  });
  it('bassHome: E2 (40) to E♭3 (51), by pitch class', () => {
    expect([28, 39, 40, 48, 51, 52, 63, 64, 75].map(bassHome)).toEqual([40, 51, 40, 48, 51, 40, 51, 40, 51]);
  });
  it('bass: a wrong answer also counts against the chosen bass degree, not the melody one', () => {
    const q = generateDegreeId('deg-bass', { ...base, voice: 'bass' }, 4);
    const wrong = q.answer === '1' ? '5' : '1';
    const a = { skillIds: q.skillIds, params: { ...q.params }, answer: wrong, correct: false, key: 'C:major', timbre: 'piano', clientTs: '2026-01-01T00:00:00Z', id: 'x' } as unknown as AttemptRecord;
    expect(masteryOf([a], `bass.${wrong}.major`).trials).toBe(1);
    expect(masteryOf([a], `degree.${wrong}.major`).trials).toBe(0);
  });
});
