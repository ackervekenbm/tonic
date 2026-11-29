// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { AttemptRecord } from '@tonic/shared';
import { describe, expect, it } from 'vitest';
import { cadence, compare, generate, KIND_REGISTRY, type DictationParams, type DictationQuestion } from '../src';

const all = ['piano', 'synth', 'organ', 'pluck'] as const;
const shapes: DictationParams[] = [
  { length: [3, 4], degrees: ['1', '2', '3'], start: 'tonic', maxLeap: 1, register: [48, 76], timbres: [...all], skill: 'melody.short' },
  { length: [5, 8], degrees: ['1', '2', '3', '4', '5'], start: 'tonic', maxLeap: 2, register: [48, 76], timbres: [...all], skill: 'melody.medium' },
  { length: [9, 16], degrees: ['1', '2', '3', '4', '5', '6', '7'], start: 'any', maxLeap: 3, register: [48, 76], timbres: [...all], skill: 'melody.long' },
  { length: [3, 8], degrees: ['1', '2', '3', '5', '6'], start: 'any', maxLeap: 2, register: [48, 76], timbres: [...all], skill: 'melody.pentatonic' },
];
const gen = (p: DictationParams, seed: number) => generate({ id: 'dict', kind: 'dictation', params: p }, seed) as DictationQuestion;

describe('dictation', () => {
  it('300 seeds per shape: length in range, start rule, leaps ≤ maxLeap, degrees in the set, short phrases end on 1', () => {
    for (const p of shapes)
      for (let seed = 0; seed < 300; seed++) {
        const q = gen(p, seed);
        const n = q.notes.length;
        expect(n).toBeGreaterThanOrEqual(p.length[0]);
        expect(n).toBeLessThanOrEqual(p.length[1]);
        if (p.start === 'tonic') expect(q.notes[0]).toBe('1');
        q.notes.forEach((d, i) => {
          expect(p.degrees).toContain(d);
          if (i) expect(Math.abs(Number(d) - Number(q.notes[i - 1]))).toBeLessThanOrEqual(p.maxLeap);
        });
        if (n <= 5) expect(q.notes.at(-1)).toBe('1');
        expect(q.answer).toBe(q.notes.join('-'));
        expect(q.skillIds).toEqual([p.skill]);
        // The octave above the tonic, 0.5 s apart, 0.45 s long, after the cadence.
        expect(q.context).toEqual(cadence(q.key, q.tonicMidi));
        expect(q.prompt).toHaveLength(n);
        q.prompt.forEach((e, i) => {
          expect(e.midi - q.tonicMidi).toBeGreaterThanOrEqual(0);
          expect(e.midi - q.tonicMidi).toBeLessThan(12);
          expect(e.time).toBeCloseTo(q.prompt[0]!.time + i * 0.5);
          expect(e.duration).toBe(0.45);
        });
      }
  });

  it('phrases of every length up to 5 occur, and end on 1', () => {
    const p = { ...shapes[3]!, length: [3, 5] as [number, number] };
    const lengths = new Set<number>();
    for (let seed = 0; seed < 300; seed++) {
      const q = gen(p, seed);
      lengths.add(q.notes.length);
      expect(q.notes.at(-1)).toBe('1');
    }
    expect([...lengths].sort()).toEqual([3, 4, 5]);
  });

  it('a 16-note answer fits an attempt record; grading is all or nothing, compare is per note', () => {
    const q = gen({ ...shapes[2]!, length: [16, 16] }, 1);
    expect(q.answer.length).toBeLessThanOrEqual(50);
    expect(AttemptRecord.shape.answer.safeParse(q.answer).success).toBe(true);
    const wrong = q.notes.map((d, i) => (i === 6 ? (d === '1' ? '2' : '1') : d)).join('-');
    expect(KIND_REGISTRY.dictation.grade(q, q.answer)).toBe(true);
    expect(KIND_REGISTRY.dictation.grade(q, wrong)).toBe(false);
    expect(compare(q, wrong).map((ok, i) => ok || i)).toEqual(q.notes.map((_, i) => i !== 6 || 6));
    expect(KIND_REGISTRY.dictation.skills(shapes[0])).toEqual(['melody.short']);
  });

  it('staged on piano, it is the same phrase', () => {
    for (let seed = 0; seed < 50; seed++) {
      const full = gen(shapes[2]!, seed);
      const piano = gen({ ...shapes[2]!, timbres: ['piano'] }, seed);
      expect(piano.timbre).toBe('piano');
      expect({ ...piano, timbre: 0, params: 0 }).toEqual({ ...full, timbre: 0, params: 0 });
    }
  });
});
