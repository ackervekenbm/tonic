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
 * too, with `course` set, `lesson` empty and kind `test`, so its course's lessons can date their pass by the local day.
 */
export interface Run { id: string; lesson: string; course?: string; kind: RunKind; day: number; size: number; right: number; complete: boolean; passed: boolean }

/** Runs grouped by `params.run` (and passed test-outs by `params.testOut`), in the order they ended; `day` is the last answer's local day. */
export function runsOf(attempts: AttemptRecord[], tzOffsetMin: number, content: Content = bundled): Run[] {
  const groups = new Map<string, AttemptRecord[]>();
  for (const a of [...attempts].sort(byTimeThenId)) {
    const p = a.params ?? {};
    // Test-out answers never carry `params.run`, so they group by `params.testOut` instead.
    const key = typeof p.run === 'string' && typeof p.lesson === 'string' && KINDS.includes(p.runKind as string) ? `r:${p.run}` : typeof p.testOut === 'string' ? `o:${p.testOut}` : null;
    if (!key) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(a);
  }
  const runs: [AttemptRecord, Run][] = [];
  for (const [key, list] of groups) {
    const end = list.at(-1)!;
    const graded = list.filter((a) => a.correct !== null);
    const right = graded.filter((a) => a.correct).length;
    const day = localDay(Date.parse(end.clientTs), tzOffsetMin);
    if (key.startsWith('o:')) {
      const [course] = testedOutCourses(list, content);
      if (course) runs.push([end, { id: key.slice(2), lesson: '', course, kind: 'test', day, size: TEST_OUT_SIZE, right, complete: true, passed: true }]);
      continue;
    }
    const p = end.params;
    const kind = p.runKind as RunKind;
    const size = typeof p.runSize === 'number' && p.runSize > 0 ? p.runSize : Infinity;
    const complete = list.length >= size;
    const passed = complete && kind !== 'practice' && graded.length > 0 && right / graded.length >= PASS;
    runs.push([end, { id: key.slice(2), lesson: p.lesson as string, kind, day, size, right, complete, passed }]);
  }
  return runs.sort(([a], [b]) => byTimeThenId(a, b)).map(([, r]) => r);
}

/** A lesson's graded practice answers, oldest first. */
export const practiceAnswers = (lesson: Lesson, attempts: AttemptRecord[]) =>
  attempts
    .filter((a) => a.params?.lesson === lesson.id && a.params.runKind === 'practice' && typeof a.params.run === 'string' && a.correct !== null)
    .sort(byTimeThenId);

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
  if (!lesson.exercises.length) {
    // `seen` stays on the device; the next lesson with a test, once passed, says as much from the synced log.
    const next = content.lessons.slice(content.lessons.indexOf(lesson) + 1).find((l) => testTemplates(l, content).length);
    const nextPassed = !!next && runs.some((r) => r.passed && (r.course ? content.courses.find((c) => c.id === r.course)!.lessons.includes(next.id) : r.lesson === next.id));
    return { ...none, step: seen.has(lesson.id) || outCourse || nextPassed ? 'done' : 'not-started' };
  }

  const mine = runs.filter((r) => r.lesson === lesson.id);
  const practice = practiceAnswers(lesson, attempts).slice(-PRACTICE_SIZE);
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
    if (!r.complete || r.kind === 'practice' || !(r.lesson === lesson.id || (outCourse && r.course === outCourse))) continue;
    if (passDay === null) {
      if (r.kind === 'test' && r.passed) [passDay, open] = [r.day, r.day + RETEST_GAPS[0]!];
      continue;
    }
    if (r.kind !== (retestsDone < 2 ? 'retest' : 'review') || r.day < open) continue;
    if (!r.passed) open = r.day + 1;
    else if (retestsDone < 2) open = r.day + (++retestsDone < 2 ? RETEST_GAPS[1]! : REVIEW_GAPS[0]!);
    else open = r.day + REVIEW_GAPS[Math.min(++reviewsDone, REVIEW_GAPS.length - 1)]!;
  }
  if (passDay === null) return { ...none, step: started, recent, ready };
  return { step: retestsDone >= 2 ? 'mastered' : 'passed', recent, ready, retestsDone, due: today >= open ? (retestsDone < 2 ? 'retest' : 'review') : null, nextDay: open };
}

/** The first lesson, in content order, not yet passed; else the last. */
export const nextLesson = (content: Content, progress: Map<string, LessonProgress>): Lesson =>
  content.lessons.find((l) => !isPassed(progress.get(l.id) ?? { step: 'not-started' } as LessonProgress)) ?? content.lessons.at(-1)!;

const MAX_CHECKS = 2;

/**
 * Today: up to two due re-tests or reviews, oldest first, then the next lesson's next step (read it if unseen, take
 * the test once ready, else practise); null once every lesson is passed. `seen`: lessons read, for one not yet started.
 */
export function todayList(content: Content, progress: Map<string, LessonProgress>, seen: Set<string> = new Set()) {
  const checks = content.lessons
    .flatMap((l) => {
      const p = progress.get(l.id);
      return p?.due && p.nextDay !== null ? [{ lesson: l.id, kind: p.due, nextDay: p.nextDay }] : [];
    })
    .sort((a, b) => a.nextDay - b.nextDay)
    .slice(0, MAX_CHECKS)
    .map(({ lesson, kind }) => ({ lesson, kind }));
  const lesson = nextLesson(content, progress);
  const p = progress.get(lesson.id);
  const done = !!p && isPassed(p);
  const action = !p || (p.step === 'not-started' && !seen.has(lesson.id)) ? 'read' : p.ready ? 'test' : 'practise';
  const next: { lesson: string; action: 'read' | 'practise' | 'test' } | null = done ? null : { lesson: lesson.id, action };
  return { checks, next };
}
