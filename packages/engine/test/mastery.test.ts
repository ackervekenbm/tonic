import type { AttemptRecord } from '@tonic/shared';
import { describe, expect, it } from 'vitest';
import { masteryOf } from '../src';

const mk = (i: number, o: Partial<AttemptRecord> = {}): AttemptRecord => ({
  id: `018f0000-0000-7000-8000-${String(i).padStart(12, '0')}`,
  skillIds: ['s'],
  templateId: 't',
  contentVersion: 'abcdefabcdef',
  generatorVersion: 1,
  seed: i,
  params: {},
  key: i % 2 ? 'C:major' : 'D:major',
  timbre: i % 2 ? 'piano' : 'synth',
  answer: '1',
  correct: true,
  selfGrade: null,
  latencyMs: 1,
  clientTs: new Date(Date.UTC(2026, 0, 1, 0, 0, i)).toISOString(),
  ...o,
});
const run = (n: number, f: (i: number) => Partial<AttemptRecord> = () => ({})) =>
  Array.from({ length: n }, (_, i) => mk(i, f(i)));

describe('masteryOf', () => {
  it('20 correct, 2 keys x 2 timbres', () =>
    expect(masteryOf(run(20), 's')).toMatchObject({ mastered: true, accuracy: 1, trials: 20 }));
  it('19 attempts not mastered', () => expect(masteryOf(run(19), 's').mastered).toBe(false));
  it('1 key not mastered', () =>
    expect(masteryOf(run(20, () => ({ key: 'C:major' })), 's').mastered).toBe(false));
  it('18/20 mastered', () =>
    expect(masteryOf(run(20, (i) => ({ correct: i >= 2 })), 's').mastered).toBe(true));
  it('17/20 not mastered', () =>
    expect(masteryOf(run(20, (i) => ({ correct: i >= 3 })), 's').mastered).toBe(false));
  it('only last 20 count', () =>
    expect(masteryOf(run(30, (i) => ({ correct: i >= 10 })), 's').mastered).toBe(true));
  it('self-grade close x20 gives 0.5', () =>
    expect(
      masteryOf(run(20, () => ({ correct: null, selfGrade: 'close' })), 's').accuracy,
    ).toBe(0.5));
});
