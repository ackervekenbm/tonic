// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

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
  key: ['C:major', 'D:major', 'E:major', 'F:major'][i % 4]!,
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
  it('theory class ignores keys and timbres', () => {
    const a = run(20, () => ({ skillIds: ['notes.naturals'], key: '-', timbre: '-' }));
    expect(masteryOf(a, 'notes.naturals', 'theory').mastered).toBe(true);
    expect(masteryOf(a, 'notes.naturals').mastered).toBe(false);
  });
  it('20 correct, 4 keys x 2 timbres', () =>
    expect(masteryOf(run(20), 's')).toMatchObject({ mastered: true, accuracy: 1, trials: 20 }));
  it('19 attempts not mastered', () => expect(masteryOf(run(19), 's').mastered).toBe(false));
  it('1 key not mastered', () =>
    expect(masteryOf(run(20, () => ({ key: 'C:major' })), 's').mastered).toBe(false));
  it('3 keys not mastered (ear skills need 4)', () =>
    expect(masteryOf(run(20, (i) => ({ key: ['C:major', 'D:major', 'E:major'][i % 3]! })), 's')).toMatchObject({ keys: 3, mastered: false }));
  it('a pick between two degrees counts half: 20 make 10 trials, 40 master; a wrong one weighs half', () => {
    const two = { params: { degrees: ['1', '5'] } };
    expect(masteryOf(run(20, () => two), 's')).toMatchObject({ trials: 10, mastered: false });
    expect(masteryOf(run(40, () => two), 's')).toMatchObject({ trials: 20, accuracy: 1, mastered: true });
    // 4 wrong of 40 two-choice is 90%; the same 4 among 20 seven-choice answers is 80%.
    expect(masteryOf(run(40, (i) => ({ ...two, correct: i >= 4 })), 's')).toMatchObject({ accuracy: 0.9, mastered: true });
    const seven = { params: { degrees: ['1', '2', '3', '4', '5', '6', '7'] } };
    expect(masteryOf(run(20, (i) => ({ ...seven, correct: i >= 4 })), 's')).toMatchObject({ accuracy: 0.8, mastered: false });
    // Two-choice answers, then 20 among seven: only the seven-choice ones are left in the window.
    const mixed = run(40, (i) => (i < 20 ? { ...two, correct: false } : seven));
    expect(masteryOf(mixed, 's')).toMatchObject({ trials: 20, accuracy: 1, mastered: true });
    // Half of each: 10 seven-choice and 20 two-choice answers fill the window.
    const half = run(40, (i) => (i % 2 ? seven : two));
    expect(masteryOf(half, 's').trials).toBe(20);
  });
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
  it('orders mixed-precision timestamps by time', () => {
    // 20 correct then 1 wrong at 00:00:00Z, which is earlier than the .5Z ones
    const early = mk(100, { correct: false, clientTs: '2026-01-01T00:00:00Z' });
    const rest = run(20, (i) => ({ clientTs: `2026-01-01T00:00:00.${i % 9 + 1}Z` }));
    expect(masteryOf([early, ...rest], 's')).toMatchObject({ trials: 20, accuracy: 1 });
  });
  it('always answering "1" across mixed degree questions does not master degree.1', () => {
    // Alternating questions on degrees 1 and 5, answered "1" every time: right on the 1s, wrong on the 5s.
    const attempts = run(40, (i) => {
      const d = i % 4 < 2 ? '1' : '5';
      return { skillIds: [`degree.${d}.major`], templateId: 'deg-1-5-major', answer: '1', correct: d === '1' };
    });
    const one = masteryOf(attempts, 'degree.1.major');
    expect(one).toMatchObject({ trials: 20, accuracy: 0.5, mastered: false });
    expect(masteryOf(attempts, 'degree.5.major')).toMatchObject({ trials: 20, accuracy: 0, mastered: false });
  });
  it('a wrong answer counts only against the chosen degree, not other skills', () => {
    const wrong = mk(0, { skillIds: ['degree.5.major'], answer: '3', correct: false });
    expect(masteryOf([wrong], 'degree.3.major')).toMatchObject({ trials: 1, accuracy: 0 });
    expect(masteryOf([wrong], 'degree.1.major').trials).toBe(0);
    expect(masteryOf([mk(1, { answer: '3', correct: false })], 'degree.3.major').trials).toBe(0); // not a degree-id attempt
  });
});
