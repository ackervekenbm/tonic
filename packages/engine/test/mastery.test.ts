// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import type { AttemptRecord } from '@tonic/shared';
import { describe, expect, it } from 'vitest';
import { answerWeight, HALF_WEIGHT_FROM, MASTERY_DAYS, masteryOf, MULTI_DAY_FROM, reviewOf } from '../src';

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
  // Answers after MULTI_DAY_FROM: on `day` days from 2026-12-10, at noon UTC (tz 0).
  const onDays = (n: number, day: (i: number) => number) => run(n, (i) => ({ clientTs: new Date(Date.UTC(2026, 11, 10 + day(i), 12, 0, i)).toISOString() }));
  it('passing in one sitting is not mastery: it needs answers on 3 days, any 3, not in a row', () => {
    expect(MASTERY_DAYS).toBe(3);
    expect(masteryOf(onDays(20, () => 0), 's', 'ear', 0)).toMatchObject({ passed: true, days: 1, mastered: false });
    expect(masteryOf(onDays(40, (i) => (i < 20 ? 0 : 1)), 's', 'ear', 0)).toMatchObject({ passed: true, days: 2, mastered: false });
    // Days 0, 3 and 9; the last sitting alone fills the window, the earlier days still count.
    expect(masteryOf(onDays(24, (i) => (i < 2 ? 0 : i < 4 ? 3 : 9)), 's', 'ear', 0)).toMatchObject({ passed: true, days: 3, mastered: true });
    expect(masteryOf(onDays(20, (i) => i % 3), 'notes', 'theory', 0).mastered).toBe(false); // other skill: no answers
    const theory = run(20, (i) => ({ skillIds: ['notes'], key: '-', timbre: '-', clientTs: new Date(Date.UTC(2026, 11, 10 + (i % 3), 12)).toISOString() }));
    expect(masteryOf(theory, 'notes', 'theory', 0)).toMatchObject({ days: 3, mastered: true });
    // Days come from the device's clock: 23:30 and 00:30 local are two days.
    const late = onDays(20, () => 0).map((a, i) => ({ ...a, clientTs: new Date(Date.UTC(2026, 11, 10, i < 10 ? 22 : 23, 30, i)).toISOString() }));
    expect(masteryOf(late, 's', 'ear', 0).days).toBe(1);
    expect(masteryOf(late, 's', 'ear', -60).days).toBe(2); // UTC+1
  });
  it('passed on answers before MULTI_DAY_FROM keeps mastery under the old rule while it still passes', () => {
    const before = run(20, (i) => ({ clientTs: new Date(MULTI_DAY_FROM - 60_000 + i).toISOString() }));
    expect(masteryOf(before, 's', 'ear', 0)).toMatchObject({ days: 1, mastered: true });
    // Later misses still take it away.
    const misses = run(5, (i) => ({ correct: false, clientTs: new Date(MULTI_DAY_FROM + 60_000 + i).toISOString() }));
    expect(masteryOf([...before, ...misses], 's', 'ear', 0).mastered).toBe(false);
    // Not passed before the cutoff: the new rule.
    expect(masteryOf([...before.slice(0, 10), ...onDays(10, () => 0)], 's', 'ear', 0)).toMatchObject({ passed: true, mastered: false });
  });
  it('reviews start the day after a pass, so they bring the learner back for the days mastery needs', () => {
    const day1 = Math.floor(Date.UTC(2026, 11, 10) / 86_400_000);
    expect(reviewOf(onDays(20, () => 0), 's', 0).dueDay).toBe(day1 + 1);
  });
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
  it('a degree-id pick between two degrees counts half: 20 make 10 trials, 40 master; a wrong one weighs half', () => {
    const one = 'degree.1.major';
    const at = (i: number) => new Date(Date.UTC(2026, 11, 8, 0, 0, i)).toISOString(); // after HALF_WEIGHT_FROM
    const two = (i: number) => ({ skillIds: [one], params: { degrees: ['1', '5'] }, clientTs: at(i) });
    const seven = (i: number) => ({ skillIds: [one], params: { degrees: ['1', '2', '3', '4', '5', '6', '7'] }, clientTs: at(i) });
    expect(masteryOf(run(20, two), one)).toMatchObject({ trials: 10, passed: false });
    expect(masteryOf(run(40, two), one)).toMatchObject({ trials: 20, accuracy: 1, passed: true });
    // 4 wrong of 40 two-choice is 90%; the same 4 among 20 seven-choice answers is 80%.
    expect(masteryOf(run(40, (i) => ({ ...two(i), correct: i >= 4 })), one)).toMatchObject({ accuracy: 0.9, passed: true });
    expect(masteryOf(run(20, (i) => ({ ...seven(i), correct: i >= 4 })), one)).toMatchObject({ accuracy: 0.8, passed: false });
    // Two-choice answers, then 20 among seven: only the seven-choice ones are left in the window.
    expect(masteryOf(run(40, (i) => (i < 20 ? { ...two(i), correct: false } : seven(i))), one)).toMatchObject({ trials: 20, accuracy: 1, passed: true });
    expect(masteryOf(run(40, (i) => (i % 2 ? seven(i) : two(i))), one).trials).toBe(20);
  });
  it('only two-degree degree-id picks count half: not hum, not dictation, not a two-degree pick logged before the change', () => {
    const at = (i: number) => new Date(Date.UTC(2026, 11, 8, 0, 0, i)).toISOString();
    const deg = { skillIds: ['degree.1.major'], params: { degrees: ['1', '5'] } };
    expect(answerWeight(mk(0, { ...deg, clientTs: at(0) }))).toBe(0.5);
    expect(answerWeight(mk(0, { ...deg, skillIds: ['bass.1.major'], clientTs: at(0) }))).toBe(0.5);
    expect(answerWeight(mk(0, { ...deg, clientTs: new Date(HALF_WEIGHT_FROM - 1).toISOString() }))).toBe(1); // grandfathered
    expect(answerWeight(mk(0, { ...deg, clientTs: new Date(HALF_WEIGHT_FROM).toISOString() }))).toBe(0.5);
    expect(answerWeight(mk(0, { ...deg, correct: null, selfGrade: 'nailed', clientTs: at(0) }))).toBe(1); // hum
    expect(answerWeight(mk(0, { ...deg, skillIds: ['melody.short'], clientTs: at(0) }))).toBe(1); // dictation
    expect(answerWeight(mk(0, { skillIds: ['degree.1.major'], params: { degrees: ['1', '3', '5'] }, clientTs: at(0) }))).toBe(1);
    // A learner who mastered 1 vs 5 before the change keeps it.
    expect(masteryOf(run(20, () => deg), 'degree.1.major')).toMatchObject({ trials: 20, mastered: true });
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
