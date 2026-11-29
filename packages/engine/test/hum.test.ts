// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { AttemptRecord } from '@tonic/shared';
import { describe, expect, it } from 'vitest';
import { cadence, generate, generateDegreeId, KIND_REGISTRY, masteryOf, type HumParams } from '../src';

const params: HumParams = { degrees: ['1', '3', '5'], register: [48, 76], timbres: ['piano', 'synth', 'organ', 'pluck'] };
const gen = (seed: number, p = params) => generate({ id: 'hum-1-3-5', kind: 'hum', params: p }, seed);
const at = (i: number) => new Date(Date.UTC(2026, 0, 1, 0, 0, i)).toISOString();

describe('hum', () => {
  it('the cadence, then the target degree as the prompt (played on Reveal), in its degree skill', () => {
    for (let seed = 0; seed < 100; seed++) {
      const q = gen(seed);
      const d = generateDegreeId('hum-1-3-5', { mode: 'major', ...params }, seed);
      expect(q.context).toEqual(cadence(q.key!, q.tonicMidi!));
      expect(q.prompt).toEqual(d.prompt);
      expect(q.answer).toBe(d.answer);
      expect(q.skillIds).toEqual([`degree.${q.answer}.major`]);
    }
  });

  it('self-graded: grade is null, and the kind says so', () => {
    expect(KIND_REGISTRY.hum.grade(gen(1), 'nailed')).toBeNull();
    expect(KIND_REGISTRY.hum.selfGraded).toBe(true);
    expect(KIND_REGISTRY.hum.skills(params)).toEqual(['degree.1.major', 'degree.3.major', 'degree.5.major']);
  });

  it('staged on piano, it is the same question', () => {
    for (let seed = 0; seed < 50; seed++) {
      const piano = gen(seed, { ...params, timbres: ['piano'] });
      const full = gen(seed);
      expect(piano.timbre).toBe('piano');
      expect({ ...piano, timbre: 0, params: 0 }).toEqual({ ...full, timbre: 0, params: 0 });
    }
  });

  it('a logged self-grade validates; 10 right plus 10 hum misses weigh to 10 / 15', () => {
    const base = {
      skillIds: ['degree.5.major'], templateId: 't', contentVersion: '000000000000', generatorVersion: 1, seed: 1, params: {},
      key: 'C:major', timbre: 'piano', latencyMs: 100,
    };
    const right = Array.from({ length: 10 }, (_, i) => ({ ...base, id: `0190a000-0000-7000-8000-${String(i).padStart(12, '0')}`, answer: '5', correct: true, selfGrade: null, clientTs: at(i) }));
    const missed = Array.from({ length: 10 }, (_, i) => ({ ...base, id: `0190a000-0000-7000-8000-${String(i + 10).padStart(12, '0')}`, answer: 'missed', correct: null, selfGrade: 'missed' as const, clientTs: at(i + 10) }));
    for (const r of [...right, ...missed]) expect(AttemptRecord.safeParse(r).success).toBe(true);
    const m = masteryOf([...right, ...missed], 'degree.5.major');
    expect(m.trials).toBe(20);
    expect(m.accuracy).toBeCloseTo(10 / 15);
  });
});
