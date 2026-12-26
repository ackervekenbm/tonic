// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { generateDegreeId, gradeChoice, resolution, keyId, type DegreeIdParams, type DegreeIdQuestion } from '../src';

const params: DegreeIdParams = { mode: 'major', degrees: ['1', '3', '5'], timbres: ['piano', 'synth'], register: [48, 72] };
const gen = (seed: number) => generateDegreeId('t', params, seed);

describe('degreeId', () => {
  it('deterministic', () => expect(gen(7)).toEqual(gen(7)));
  it('answer in degrees, keys random', async () => {
    await fc.assert(fc.property(fc.integer({ min: 1, max: 200 }), (s) => params.degrees.includes(gen(s).answer)));
    const ids = new Set(Array.from({ length: 200 }, (_, i) => keyId(gen(i + 1).key)));
    expect(ids.size).toBeGreaterThanOrEqual(8);
  });
  it('tonic in register', () => {
    for (let s = 1; s <= 50; s++) {
      const q = gen(s);
      expect(q.tonicMidi).toBeGreaterThanOrEqual(48);
      expect(q.tonicMidi + 12).toBeLessThanOrEqual(72);
    }
  });
  it('prompt starts after context', () => {
    const q = gen(3);
    expect(q.prompt[0]?.time).toBeCloseTo(Math.max(...q.context.map((e) => e.time + e.duration)) + 0.4);
  });
  it('resolution', () => {
    const q = { key: { tonic: 0, mode: 'major' }, tonicMidi: 60, params, choices: ['1', '2', '3', '4', '5', '6', '7'] } as DegreeIdQuestion;
    const m = (d: '1' | '3' | '5') => resolution(q, d).map((e) => e.midi);
    expect(m('3')).toEqual([64, 62, 60]);
    expect(m('5')).toEqual([67, 69, 71, 72]);
    expect(m('1')).toEqual([60]);
    expect(resolution(q, '5').map((e) => e.time)).toEqual([0, 0.35, 0.7, 1.05].map((x) => expect.closeTo(x)));
    expect(resolution(q, "5")[3]?.duration).toBe(1);
    // Before 6 and 7 are taught (1 vs 5, or 1, 3 and 5), 5 falls straight home.
    for (const choices of [['1', '5'], ['1', '3', '5']] as const) {
      const early = { ...q, choices: [...choices] } as DegreeIdQuestion;
      expect(resolution(early, '5').map((e) => e.midi)).toEqual([67, 60]);
      expect(resolution(early, '3').map((e) => e.midi)).toEqual([64, 62, 60]);
    }
  });
  it('gradeChoice and skillIds', () => {
    const q = gen(5);
    for (const d of ['1', '2', '3', '4', '5', '6', '7'] as const) expect(gradeChoice(q, d)).toBe(d === q.answer);
    expect(q.skillIds).toEqual([`degree.${q.answer}.major`]);
  });
});
