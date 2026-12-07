// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { loadContent, type Content } from '@tonic/content';
import { KIND_REGISTRY, type Mastery } from '@tonic/engine';
import type { AttemptRecord } from '@tonic/shared';

export const TEST_OUT_SIZE = 20;
export const TEST_OUT_PASS = 0.9;

const bundled = loadContent();

/** Templates practised for real: a test-out run doesn't start a lesson, so its theory still comes first. */
export const practicedTemplates = (attempts: AttemptRecord[]) => new Set(attempts.filter((a) => typeof a.params?.testOut !== 'string').map((a) => a.templateId));

/** A course's exercise templates, in lesson order, each once. */
export const courseTemplates = (courseId: string, content: Content = bundled): string[] => [
  ...new Set(content.courses.find((c) => c.id === courseId)?.lessons.flatMap((id) => content.lessons.find((l) => l.id === id)?.exercises ?? []) ?? []),
];

/** The templates a course's test-out asks: a pass needs graded answers, so self-graded kinds (hum) and `testOut: false` ones stay out. */
export const testOutTemplates = (courseId: string, content: Content = bundled): string[] =>
  courseTemplates(courseId, content).filter((id) => {
    const k = KIND_REGISTRY[content.templates.find((t) => t.id === id)!.kind];
    return !k.selfGraded && k.testOut !== false;
  });

/** Courses passed by a test-out run: attempts sharing one `params.testOut`, all on one course's templates. */
export function testedOutCourses(attempts: AttemptRecord[], content: Content = bundled): Set<string> {
  const courseOf = new Map(content.courses.flatMap((c) => c.lessons.flatMap((id) => content.lessons.find((l) => l.id === id)?.exercises.map((t) => [t, c.id] as const) ?? [])));
  const runs = new Map<string, AttemptRecord[]>();
  for (const a of attempts) {
    const run = a.params?.testOut;
    if (typeof run === 'string') runs.set(run, [...(runs.get(run) ?? []), a]);
  }
  const out = new Set<string>();
  for (const run of runs.values()) {
    const graded = run.filter((a) => a.correct !== null);
    const courses = new Set(run.map((a) => courseOf.get(a.templateId)));
    const [course] = courses;
    if (courses.size !== 1 || !course || graded.length < TEST_OUT_SIZE) continue;
    if (graded.filter((a) => a.correct).length / graded.length >= TEST_OUT_PASS) out.add(course);
  }
  return out;
}

/**
 * Done: every skill passed (mastery's window rule; the "Mastered" label also waits for the days; no skills: seen), or its course tested out. Lessons share skills (hum, melody), so a lesson
 * with exercises also needs one of its own practised for real (`practiced`: `practicedTemplates`).
 */
export function isLessonDone(
  lesson: { id: string; skills: string[]; exercises: string[] },
  mastery: Map<string, Pick<Mastery, 'passed'>>,
  seen: Set<string>,
  testedOut: Set<string>,
  practiced: Set<string>,
  content: Content = bundled,
): boolean {
  const course = content.courses.find((c) => c.lessons.includes(lesson.id));
  if (course && testedOut.has(course.id)) return true;
  if (!lesson.skills.length) return seen.has(lesson.id);
  return lesson.skills.every((s) => mastery.get(s)?.passed === true) && (!lesson.exercises.length || lesson.exercises.some((t) => practiced.has(t)));
}
