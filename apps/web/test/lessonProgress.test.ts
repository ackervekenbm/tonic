// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { loadContent } from '@tonic/content';
import type { AttemptRecord } from '@tonic/shared';
import { describe, expect, it } from 'vitest';
import { type LessonProgress, lessonProgress, nextLesson, runsOf, testSize, testTemplates } from '../src/progress/lessonProgress';

const content = loadContent();
const lesson = (id: string) => content.lessons.find((l) => l.id === id)!;
const DAY = 86_400_000;
let n = 0;

/** One answer of run `run` on local day `day` (UTC unless `extra.clientTs`), noon by default. */
function ans(run: string, kind: string, lesson: string, day: number, correct: boolean | null, extra: Partial<AttemptRecord> & { size?: number } = {}): AttemptRecord {
  const { size, ...rest } = extra;
  const i = n++;
  return {
    id: `018f0000-0000-7000-8000-${String(i).padStart(12, '0')}`,
    skillIds: ['x'],
    templateId: content.lessons.find((l) => l.id === lesson)?.exercises[0] ?? 'x',
    contentVersion: 'abcdefabcdef',
    generatorVersion: 1,
    seed: i,
    params: { run, runKind: kind, lesson, runSize: size ?? (kind === 'practice' ? 10 : kind === 'test' ? 20 : 10) },
    key: 'C:major',
    timbre: 'piano',
    answer: 'x',
    correct,
    selfGrade: correct === null ? 'nailed' : null,
    latencyMs: 1,
    clientTs: new Date(day * DAY + DAY / 2 + i * 1000).toISOString(),
    ...rest,
  };
}
/** A run of `total` answers, the first `right` right. */
const run = (id: string, kind: string, lessonId: string, day: number, right: number, total: number, extra: Partial<AttemptRecord> & { size?: number } = {}) =>
  Array.from({ length: total }, (_, i) => ans(id, kind, lessonId, day, i < right, extra));

const progress = (lessonId: string, attempts: AttemptRecord[], today: number, opts: { tz?: number; seen?: string[]; testedOut?: string[] } = {}): LessonProgress =>
  lessonProgress(lesson(lessonId), runsOf(attempts, opts.tz ?? 0, content), attempts, new Set(opts.seen ?? []), new Set(opts.testedOut ?? []), today, content);

const L = 'nk-higher-lower';

describe('lessonProgress', () => {
  it('not started without a practice run; practising after one answer', () => {
    expect(progress(L, [], 100).step).toBe('not-started');
    const p = progress(L, [ans('p1', 'practice', L, 100, true)], 100);
    expect(p.step).toBe('practising');
    expect(p.recent).toEqual({ right: 1, of: 1 });
    expect(p.ready).toBe(false);
  });

  it('untagged attempts count for nothing', () => {
    const untagged = run('p1', 'test', L, 100, 20, 20).map((a) => ({ ...a, params: {} }));
    expect(progress(L, untagged, 100)).toMatchObject({ step: 'not-started', recent: null });
  });

  it('a test of 18/20 passes; 17/20 does not', () => {
    expect(progress(L, run('t1', 'test', L, 100, 18, 20), 100)).toMatchObject({ step: 'passed', due: null, nextDay: 101, retestsDone: 0 });
    expect(progress(L, run('t1', 'test', L, 100, 17, 20), 100)).toMatchObject({ step: 'practising', due: null, nextDay: null });
  });

  it('a test left at 7 of 20 counts for nothing', () => {
    expect(progress(L, run('t1', 'test', L, 100, 7, 7), 100).step).toBe('practising');
    expect(runsOf(run('t1', 'test', L, 100, 7, 7), 0, content)[0]).toMatchObject({ size: 20, right: 7, complete: false, passed: false });
  });

  it('re-test 1 opens the day after the pass, by local day', () => {
    // 22:50 UTC on day 100 is 23:50 local at UTC+1 (getTimezoneOffset −60): the pass is on local day 100.
    const late = run('t1', 'test', L, 100, 20, 20).map((a, i) => ({ ...a, clientTs: new Date(100 * DAY + 22 * 3_600_000 + 50 * 60_000 + i).toISOString() }));
    expect(progress(L, late, 100, { tz: -60 })).toMatchObject({ step: 'passed', due: null, nextDay: 101 });
    expect(progress(L, late, 101, { tz: -60 })).toMatchObject({ due: 'retest', nextDay: 101 });
  });

  it('re-test 2 opens 3 days after re-test 1 passed; two passes → mastered', () => {
    const a = [...run('t1', 'test', L, 100, 20, 20), ...run('r1', 'retest', L, 102, 10, 10)];
    expect(progress(L, a, 102)).toMatchObject({ step: 'passed', retestsDone: 1, due: null, nextDay: 105 });
    expect(progress(L, a, 105).due).toBe('retest');
    // A re-test taken before it opens counts for nothing.
    expect(progress(L, [...a, ...run('r2', 'retest', L, 104, 10, 10)], 104)).toMatchObject({ retestsDone: 1, nextDay: 105 });
    const m = progress(L, [...a, ...run('r2', 'retest', L, 106, 9, 10)], 106);
    expect(m).toMatchObject({ step: 'mastered', retestsDone: 2, due: null, nextDay: 120 });
  });

  it('a failed re-test keeps the step and stays due the next day, not today', () => {
    const a = [...run('t1', 'test', L, 100, 20, 20), ...run('r1', 'retest', L, 103, 8, 10)];
    expect(progress(L, a, 103)).toMatchObject({ step: 'passed', retestsDone: 0, due: null, nextDay: 104 });
    expect(progress(L, a, 104).due).toBe('retest');
  });

  it('reviews fall due 14, 30, 60, then every 60 days after the last pass; mastered stays mastered when one is missed', () => {
    let a = [...run('t1', 'test', L, 100, 20, 20), ...run('r1', 'retest', L, 101, 10, 10), ...run('r2', 'retest', L, 104, 10, 10)];
    expect(progress(L, a, 104).nextDay).toBe(118);
    expect(progress(L, a, 118)).toMatchObject({ step: 'mastered', due: 'review' });
    expect(progress(L, a, 500)).toMatchObject({ step: 'mastered', due: 'review', nextDay: 118 });
    a = [...a, ...run('v1', 'review', L, 120, 10, 10)];
    expect(progress(L, a, 120).nextDay).toBe(150);
    a = [...a, ...run('v2', 'review', L, 150, 10, 10)];
    expect(progress(L, a, 150).nextDay).toBe(210);
    a = [...a, ...run('v3', 'review', L, 210, 10, 10)];
    expect(progress(L, a, 210).nextDay).toBe(270);
    a = [...a, ...run('v4', 'review', L, 270, 5, 10)];
    expect(progress(L, a, 270)).toMatchObject({ step: 'mastered', due: null, nextDay: 271 });
  });

  it('ready needs 9 of the last 10 practice answers, and a non-piano one where the lesson offers other instruments', () => {
    // Notes & keyboard is piano only.
    const nk = [...run('p1', 'practice', L, 100, 0, 5, { size: 10 }), ...run('p2', 'practice', L, 100, 9, 10)];
    expect(progress(L, nk, 100)).toMatchObject({ recent: { right: 9, of: 10 }, ready: true });
    expect(progress(L, run('p2', 'practice', L, 100, 8, 10), 100)).toMatchObject({ recent: { right: 8, of: 10 }, ready: false });
    const H = 'home-1-vs-5';
    expect(progress(H, run('p1', 'practice', H, 100, 10, 10), 100).ready).toBe(false);
    expect(progress(H, run('p1', 'practice', H, 100, 10, 10, { timbre: 'synth' }), 100).ready).toBe(true);
  });

  it('a hum-only lesson is done after one complete practice round', () => {
    const H = 'home-hum';
    expect(progress(H, run('p1', 'practice', H, 100, 0, 9).map((a) => ({ ...a, correct: null, selfGrade: 'nailed' as const })), 100).step).toBe('practising');
    const p = progress(H, Array.from({ length: 10 }, () => ans('p1', 'practice', H, 100, null)), 100);
    expect(p).toMatchObject({ step: 'done', recent: null, due: null, nextDay: null });
  });

  it('a theory-only lesson is done once seen', () => {
    const T = content.lessons.find((l) => !l.exercises.length)!.id;
    expect(progress(T, [], 100).step).toBe('not-started');
    expect(progress(T, [], 100, { seen: [T] }).step).toBe('done');
  });

  it('a theory-only lesson is done on a new device once the next lesson with a test is passed', () => {
    const T = 'home-major-scale'; // nothing seen here: seen stays on the device it happened on
    const after = content.lessons.slice(content.lessons.findIndex((l) => l.id === T) + 1).filter((l) => testTemplates(l, content).length);
    const next = after[0]!.id, size = testSize(after[0]!, content);
    expect(progress(T, run('t1', 'test', next, 100, size, size, { size }), 100).step).toBe('done');
    expect(progress(T, run('t1', 'test', next, 100, 0, size, { size }), 100).step).toBe('not-started');
    expect(progress(T, run('p1', 'practice', next, 100, 10, 10), 100).step).toBe('not-started');
    // Jumped ahead: these pages were never read.
    expect(progress(T, run('t1', 'test', after[1]!.id, 100, 20, 20), 100).step).toBe('not-started');
    // The next course skipped ahead.
    const course = content.courses.find((c) => c.id === 'chords')!;
    const tpls = content.lessons.filter((l) => course.lessons.includes(l.id)).flatMap((l) => testTemplates(l, content));
    const out = Array.from({ length: 20 }, (_, i) => ({ ...ans('x', 'test', L, 100, true), templateId: tpls[i % tpls.length]!, params: { testOut: 'o1' } }));
    expect(progress('minor-song-lab', out, 100, { testedOut: ['chords'] }).step).toBe('done');
  });

  it('a passed course test-out makes its lessons passed that day', () => {
    const tpls = content.lessons.filter((l) => content.courses[0]!.lessons.includes(l.id)).flatMap((l) => l.exercises);
    const out = Array.from({ length: 20 }, (_, i) => ({ ...ans('x', 'test', L, 100, i < 18), templateId: tpls[i % tpls.length]!, params: { testOut: 'o1' } }));
    expect(progress(L, out, 100, { testedOut: ['notes-keyboard'] })).toMatchObject({ step: 'passed', due: null, nextDay: 101 });
    expect(progress(L, out, 101, { testedOut: ['notes-keyboard'] }).due).toBe('retest');
    expect(progress('home-1-vs-5', out, 100, { testedOut: ['notes-keyboard'] }).step).toBe('not-started');
  });

  it('runs count by params.lesson whatever their templates', () => {
    const a = run('t1', 'test', L, 100, 20, 20, { templateId: 'deg-all-major' });
    expect(progress(L, a, 100).step).toBe('passed');
    expect(progress('home-6-and-7', a, 100).step).toBe('not-started');
  });

  it('either of two runs from two devices passing counts', () => {
    const one = run('t1', 'test', L, 100, 10, 20);
    const two = run('t2', 'test', L, 100, 20, 20);
    // Interleaved in time: answers alternate between the devices.
    const mixed = one.flatMap((a, i) => [a, { ...two[i]!, clientTs: new Date(Date.parse(a.clientTs) + 1).toISOString() }]);
    expect(progress(L, mixed, 100).step).toBe('passed');
    expect(runsOf(mixed, 0, content).map((r) => r.passed)).toEqual([false, true]);
  });
});

describe('test size', () => {
  it('testSize: 20 for nk-keyboard, 10 for mel-first-phrases, 20 for home-6-and-7 (hum left out)', () => {
    expect(testSize(lesson('nk-keyboard'), content)).toBe(20);
    expect(testSize(lesson('mel-first-phrases'), content)).toBe(10);
    expect(testSize(lesson('home-6-and-7'), content)).toBe(20);
    expect(testTemplates(lesson('home-6-and-7'), content)).toEqual(['deg-all-major']);
  });
});

describe('nextLesson', () => {
  it('nextLesson: the first lesson not passed, else the last', () => {
    const passed: LessonProgress = { step: 'passed', recent: null, ready: false, retestsDone: 0, due: null, nextDay: 1 };
    const all = new Map(content.lessons.map((l) => [l.id, passed]));
    expect(nextLesson(content, all).id).toBe(content.lessons.at(-1)!.id);
    all.set(content.lessons[2]!.id, { ...passed, step: 'practising' });
    expect(nextLesson(content, all).id).toBe(content.lessons[2]!.id);
    expect(nextLesson(content, new Map()).id).toBe(content.lessons[0]!.id);
  });
});
