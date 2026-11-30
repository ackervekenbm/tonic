// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import type { AttemptRecord } from '@tonic/shared';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  generate, KIND_REGISTRY, masteryOf, PROGRESSION_ID_GENERATOR_VERSION, progressionMaterial, PROGRESSIONS, ROMAN_ROOT,
  type ProgressionIdParams, type ProgressionIdQuestion, type ProgressionSet,
} from '../src';

const SETS: ProgressionSet[] = ['loops', 'cadences', 'borrowed'];
const paramsOf = (set: ProgressionSet, p: Partial<ProgressionIdParams> = {}): ProgressionIdParams =>
  ({ set, choices: Object.keys(PROGRESSIONS[set]), bpm: [70, 120], style: 'pop', timbres: ['piano', 'synth'], ...p });
const gen = (p: ProgressionIdParams, seed: number) => generate({ id: 'prog', kind: 'progression-id', params: p }, seed) as ProgressionIdQuestion;
const seeds = Array.from({ length: 300 }, (_, s) => s);
const barOf = (q: ProgressionIdQuestion, time: number) => Math.floor((time * q.bpm) / 240 + 1e-9);

describe('PROGRESSIONS', () => {
  it('the brief\'s numerals; every choice in a set the same length; cadences share the I–IV setup', () => {
    expect(PROGRESSIONS.loops).toEqual({
      axis: ['I', 'V', 'vi', 'IV'], 'axis-vi': ['vi', 'IV', 'I', 'V'], 'doo-wop': ['I', 'vi', 'IV', 'V'], 'fifties-ii': ['I', 'vi', 'ii', 'V'], 'three-chord': ['I', 'IV', 'V', 'IV'],
    });
    expect(Object.values(PROGRESSIONS.cadences).map((p) => p.slice(2))).toEqual([['V', 'I'], ['IV', 'I'], ['ii', 'V'], ['V', 'vi']]);
    expect(PROGRESSIONS.borrowed).toEqual({ 'mixo-vamp': ['I', 'bVII', 'IV', 'I'], 'minor-iv': ['I', 'IV', 'iv', 'I'], 'aeolian-climb': ['I', 'bVI', 'bVII', 'I'] });
    for (const set of SETS) {
      expect(new Set(Object.values(PROGRESSIONS[set]).map((p) => p.length)).size).toBe(1);
      for (const [id, p] of Object.entries(PROGRESSIONS[set])) if (id !== 'axis-vi') expect(p[0]).toBe('I');
    }
    for (const p of Object.values(PROGRESSIONS.cadences)) expect(p.slice(0, 2)).toEqual(['I', 'IV']);
  });
});

describe('progression-id', () => {
  it('v2: home in E3–D♯4 (52–75), as modulation, so no chord sinks to G2–B2', () => {
    expect(PROGRESSION_ID_GENERATOR_VERSION).toBe(2);
    const homes = new Set(seeds.map((s) => gen(paramsOf('loops'), s).tonicMidi));
    for (const h of homes) expect(h >= 52 && h <= 75).toBe(true);
    expect(Math.min(...homes)).toBe(52);
  });

  it('the stored v2 output (test/fixtures/progression-id-v2.json): the logged seed reproduces the key, tempo, bass and chords', () => {
    const stored = JSON.parse(readFileSync(new URL('./fixtures/progression-id-v2.json', import.meta.url), 'utf8')) as { id: string; params: ProgressionIdParams; questions: unknown[] }[];
    expect(stored.length).toBeGreaterThan(0);
    const pin = (q: ProgressionIdQuestion) => ({
      key: q.key, tonicMidi: q.tonicMidi, timbre: q.timbre, bpm: q.bpm, answer: q.answer,
      bass: q.prompt.filter((e) => e.part === 'bass').map((e) => e.midi),
      chords: q.prompt.filter((e) => e.part === 'chords' && Math.abs(((e.time * q.bpm) / 240) % 1) < 1e-6).map((e) => e.midi),
    });
    for (const t of stored) expect(t.questions.map((_, seed) => pin(generate({ id: t.id, kind: 'progression-id', params: t.params }, seed) as ProgressionIdQuestion))).toEqual(t.questions);
  });

  it('every choice is asked; skills progression.<id> / cadence.<type>; loops play twice, the others once', () => {
    for (const set of SETS) {
      const many = seeds.map((s) => gen(paramsOf(set), s));
      expect(new Set(many.map((q) => q.answer))).toEqual(new Set(Object.keys(PROGRESSIONS[set])));
      for (const q of many) {
        expect(q.skillIds).toEqual([`${set === 'cadences' ? 'cadence' : 'progression'}.${q.answer}`]);
        expect(q.key.mode).toBe('major');
        expect(q.context).toEqual([]);
        expect(q.prompt).toEqual(progressionMaterial(q, q.answer, set === 'loops' ? 2 : 1));
        const bars = 4 * (set === 'loops' ? 2 : 1);
        expect(barOf(q, q.prompt.at(-1)!.time)).toBe(bars - 1); // the answers open in the last bar
        expect(Math.max(...q.prompt.map((e) => e.time + e.duration))).toBeLessThanOrEqual((bars * 240) / q.bpm + 1e-9);
        expect(q.bpm >= 70 && q.bpm <= 120).toBe(true);
      }
    }
    expect(KIND_REGISTRY['progression-id'].skills(paramsOf('cadences', { choices: ['authentic', 'deceptive'] }))).toEqual(['cadence.authentic', 'cadence.deceptive']);
    expect(KIND_REGISTRY['progression-id'].skills(paramsOf('loops', { choices: ['axis', 'doo-wop'] }))).toEqual(['progression.axis', 'progression.doo-wop']);
    expect(KIND_REGISTRY['progression-id'].testOut).toBeUndefined();
    expect(KIND_REGISTRY['progression-id'].selfGraded).toBeUndefined();
  });

  it('no melody; the bass plays only each bar\'s root; drums and length are the same whatever the answer', () => {
    for (const set of SETS)
      for (const s of seeds.slice(0, 40)) {
        const q = gen(paramsOf(set), s);
        expect(q.prompt.some((e) => e.part === 'melody')).toBe(false);
        const p = PROGRESSIONS[set][q.answer]!;
        for (const e of q.prompt.filter((e) => e.part === 'bass'))
          expect(e.midi % 12).toBe((q.key.tonic + ROMAN_ROOT[p[barOf(q, e.time) % p.length]!]) % 12);
        const drums = (id: string) => progressionMaterial(q, id).filter((e) => e.voice);
        const ends = (id: string) => Math.max(...progressionMaterial(q, id).map((e) => e.time + e.duration));
        for (const other of q.choices) {
          expect(drums(other)).toEqual(drums(q.answer));
          expect(ends(other)).toBeCloseTo(ends(q.answer));
        }
      }
  });

  it('tempo, key and style are drawn apart from the answer: each answer is heard across the tempo range', () => {
    for (const style of ['pop', 'ballad'] as const) {
      const many = seeds.map((s) => gen(paramsOf('loops', { style }), s));
      for (const id of Object.keys(PROGRESSIONS.loops)) {
        const bpms = many.filter((q) => q.answer === id).map((q) => q.bpm);
        expect(Math.min(...bpms)).toBeLessThan(85);
        expect(Math.max(...bpms)).toBeGreaterThan(105);
        expect(new Set(many.filter((q) => q.answer === id).map((q) => q.key.tonic)).size).toBeGreaterThan(6);
      }
    }
  });

  it('only the listed choices, in the set\'s order; grades; a wrong answer counts against the chosen skill', () => {
    const q = gen(paramsOf('cadences', { choices: ['deceptive', 'authentic'] }), 5);
    expect(q.choices).toEqual(['authentic', 'deceptive']);
    const wrong = q.answer === 'authentic' ? 'deceptive' : 'authentic';
    expect(KIND_REGISTRY['progression-id'].grade(q, q.answer)).toBe(true);
    expect(KIND_REGISTRY['progression-id'].grade(q, wrong)).toBe(false);
    const a = { skillIds: q.skillIds, params: { ...q.params }, answer: wrong, correct: false, key: 'C:major', timbre: 'piano', clientTs: '2026-01-01T00:00:00Z', id: 'x' } as unknown as AttemptRecord;
    expect(masteryOf([a], `cadence.${wrong}`).trials).toBe(1);
  });

  it('a piano-only question is the same question on piano', () => {
    for (const s of seeds.slice(0, 50)) {
      const q = gen(paramsOf('borrowed'), s);
      const piano = gen(paramsOf('borrowed', { timbres: ['piano'] }), s);
      expect({ ...piano, timbre: q.timbre, params: q.params, prompt: q.prompt.map((e) => ({ ...e, timbre: e.timbre && 'x' })) })
        .toEqual({ ...q, prompt: piano.prompt.map((e) => ({ ...e, timbre: e.timbre && 'x' })) });
    }
  });
});
