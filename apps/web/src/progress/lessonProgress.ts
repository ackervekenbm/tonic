// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { loadContent, type Content, type Lesson } from '@tonic/content';
import { byTimeThenId, KIND_REGISTRY, localDay } from '@tonic/engine';
import type { AttemptRecord } from '@tonic/shared';
import { TEST_OUT_SIZE, testedOutCourses } from './testOut';

export type RunKind = 'practice' | 'test' | 'retest' | 'review';
export const PRACTICE_SIZE = 10;
export const CHECK_SIZE = 10;
export const PASS = 0.9;
/** Days from the test pass to re-test 1, and from re-test 1's pass to re-test 2. */
export const RETEST_GAPS = [1, 3];
/** Days from the last pass to each review; the last gap repeats. */
export const REVIEW_GAPS = [14, 30, 60];
const TEST_MAX = 20;
const KINDS: readonly string[] = ['practice', 'test', 'retest', 'review'];

const bundled = loadContent();

/** The templates a lesson's test asks: its graded exercises (self-graded hum stays out), in order. */
export const testTemplates = (lesson: Lesson, content: Content = bundled): string[] =>
  lesson.exercises.filter((id) => !KIND_REGISTRY[content.templates.find((t) => t.id === id)!.kind].selfGraded);

/** 20 questions, or fewer when the lesson's graded templates ask fewer (the slow kinds: 10). */
export const testSize = (lesson: Lesson, content: Content = bundled): number =>
  Math.min(TEST_MAX, testTemplates(lesson, content).reduce((n, id) => n + content.templates.find((t) => t.id === id)!.questionCount, 0));

/**
 * One run's answers: a practice round, a test, a re-test or a review of one lesson. A passed course test-out is a run
 * too, its `lesson` the course id and its kind `test`, so its lessons can date their pass by the local day.
 */
export interface Run { id: string; lesson: string; kind: RunKind; day: number; size: number; right: number; complete: boolean; passed: boolean }

/** Runs grouped by `params.run` (and passed test-outs by `params.testOut`), in the order they ended; `day` is the last answer's local day. */
export function runsOf(attempts: AttemptRecord[], tzOffsetMin: number, content: Content = bundled): Run[] {
  const groups = new Map<string, AttemptRecord[]>();
  for (const a of [...attempts].sort(byTimeThenId)) {
    const p = a.params ?? {};
    const key = typeof p.run === 'string' && typeof p.lesson === 'string' && KINDS.includes(p.runKind as string) ? `r:${p.run}` : typeof p.testOut === 'string' ? `o:${p.testOut}` : null;
    if (key) groups.set(key, [...(groups.get(key) ?? []), a]);
  }
  const runs: (Run & { end: AttemptRecord })[] = [];
  for (const [key, list] of groups) {
    const end = list.at(-1)!;
    const graded = list.filter((a) => a.correct !== null);
    const right = graded.filter((a) => a.correct).length;
    const day = localDay(Date.parse(end.clientTs), tzOffsetMin);
    if (key.startsWith('o:')) {
      const [course] = testedOutCourses(list, content);
      if (course) runs.push({ id: key.slice(2), lesson: course, kind: 'test', day, size: TEST_OUT_SIZE, right, complete: true, passed: true, end });
      continue;
    }
    const p = end.params;
    const kind = p.runKind as RunKind;
    const size = typeof p.runSize === 'number' && p.runSize > 0 ? p.runSize : Infinity;
    const complete = list.length >= size;
    const passed = complete && kind !== 'practice' && graded.length > 0 && right / graded.length >= PASS;
    runs.push({ id: key.slice(2), lesson: p.lesson as string, kind, day, size, right, complete, passed, end });
  }
  return runs.sort((a, b) => byTimeThenId(a.end, b.end)).map(({ end, ...r }) => (void end, r));
}

export type Step = 'not-started' | 'practising' | 'passed' | 'mastered' | 'done';
export interface LessonProgress {
  step: Step;
  /** The last ≤ 10 graded practice answers. */
  recent: { right: number; of: number } | null;
  ready: boolean;
  retestsDone: number;
  /** A re-test or review open today or earlier. */
  due: 'retest' | 'review' | null;
  /** The local day the next re-test or review opens. */
  nextDay: number | null;
}

export const isPassed = (p: LessonProgress) => p.step === 'passed' || p.step === 'mastered' || p.step === 'done';

/** A lesson's progress from its own runs only (and its course's test-out). */
export function lessonProgress(lesson: Lesson, runs: Run[], attempts: AttemptRecord[], seen: Set<string>, testedOut: Set<string>, today: number, content: Content = bundled): LessonProgress {
  const course = content.courses.find((c) => c.lessons.includes(lesson.id));
  const outCourse = course && testedOut.has(course.id) ? course.id : null;
  const none: LessonProgress = { step: 'not-started', recent: null, ready: false, retestsDone: 0, due: null, nextDay: null };
  if (!lesson.exercises.length) return { ...none, step: seen.has(lesson.id) || outCourse ? 'done' : 'not-started' };

  const mine = runs.filter((r) => r.lesson === lesson.id);
  const practice = attempts
    .filter((a) => a.params?.lesson === lesson.id && a.params.runKind === 'practice' && typeof a.params.run === 'string' && a.correct !== null)
    .sort(byTimeThenId)
    .slice(-PRACTICE_SIZE);
  const right = practice.filter((a) => a.correct).length;
  const recent = practice.length ? { right, of: practice.length } : null;
  const graded = testTemplates(lesson, content);
  const offersOthers = graded.some((id) => {
    const params = content.templates.find((t) => t.id === id)!.params;
    return 'timbres' in params && params.timbres.some((t) => t !== 'piano');
  });
  const ready = practice.length === PRACTICE_SIZE && right / PRACTICE_SIZE >= PASS && (!offersOthers || practice.some((a) => a.timbre !== 'piano'));
  const started = mine.length ? 'practising' : 'not-started';

  // Hum only: no test, done after one full practice round.
  if (!graded.length) return { ...none, recent, step: outCourse || mine.some((r) => r.kind === 'practice' && r.complete) ? 'done' : started };

  let passDay: number | null = null;
  let open = 0;
  let retestsDone = 0;
  let reviewsDone = 0;
  for (const r of runs) {
    if (!r.complete || r.kind === 'practice' || !(r.lesson === lesson.id || r.lesson === outCourse)) continue;
    if (passDay === null) {
      if (r.kind === 'test' && r.passed) [passDay, open] = [r.day, r.day + RETEST_GAPS[0]!];
      continue;
    }
    if (r.kind !== (retestsDone < 2 ? 'retest' : 'review') || r.day < open) continue;
    if (!r.passed) open = r.day + 1;
    else if (retestsDone < 2) open = r.day + (++retestsDone < 2 ? RETEST_GAPS[1]! : REVIEW_GAPS[0]!);
    else open = r.day + REVIEW_GAPS[Math.min(++reviewsDone, REVIEW_GAPS.length - 1)]!;
  }
  // A test-out with no run to date it (the caller knows more than the log): passed today.
  if (passDay === null && outCourse) [passDay, open] = [today, today + RETEST_GAPS[0]!];
  if (passDay === null) return { ...none, step: started, recent, ready };
  return { step: retestsDone >= 2 ? 'mastered' : 'passed', recent, ready, retestsDone, due: today >= open ? (retestsDone < 2 ? 'retest' : 'review') : null, nextDay: open };
}

/** The first lesson, in content order, not yet passed; else the last. */
export const nextLesson = (content: Content, progress: Map<string, LessonProgress>): Lesson =>
  content.lessons.find((l) => !isPassed(progress.get(l.id) ?? { step: 'not-started' } as LessonProgress)) ?? content.lessons.at(-1)!;
