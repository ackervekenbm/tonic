// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import type { Lesson } from '@tonic/content';

/** A per-user set of lesson ids in localStorage under `tonic.<name>.<userId>`, kept in memory too for this page load. */
function lessonSet(name: string) {
  const key = (userId: string) => `tonic.${name}.${userId}`;
  // This page load's, per user: a failed save must not send the learner back a step.
  const memory = new Map<string, Set<string>>();
  const remembered = (userId: string) => [...(memory.get(userId) ?? [])];
  // Storage can throw (private mode, blocked site data); fall back to what this page load has.
  const get = (userId: string): Set<string> => {
    try {
      const raw: unknown = JSON.parse(localStorage.getItem(key(userId)) ?? '[]');
      return new Set([...(Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : []), ...remembered(userId)]);
    } catch {
      return new Set(remembered(userId));
    }
  };
  const mark = (userId: string, lessonId: string): void => {
    memory.set(userId, (memory.get(userId) ?? new Set<string>()).add(lessonId));
    try {
      localStorage.setItem(key(userId), JSON.stringify([...get(userId).add(lessonId)]));
    } catch {
      // Not persisted: kept until reload.
    }
  };
  return { get, mark, reset: () => memory.clear() };
}

const seen = lessonSet('seen');
const warm = lessonSet('warmedUp');

/** Test-only: forget this page load's seen lessons and warm-ups. */
export const _resetSeen = () => (seen.reset(), warm.reset());

/** Lessons whose page the learner has read (and, once practised, seen for good). */
export const seenLessons = seen.get;
export const markSeen = seen.mark;

/** Lessons whose warm-up the learner finished or skipped: it isn't offered again. */
export const warmedUpLessons = warm.get;
export const markWarmedUp = warm.mark;

// Practised templates count too: a returning user on a new device has attempts but empty storage.
export function isLessonSeen(lesson: Lesson, seen: Set<string>, practiced: Set<string>): boolean {
  return seen.has(lesson.id) || lesson.exercises.some((t) => practiced.has(t));
}
