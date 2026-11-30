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

/** Lessons whose warm-up the learner finished or skipped: it isn't offered again (and it no longer resumes). */
export const warmedUpLessons = warm.get;
export const markWarmedUp = (userId: string, lessonId: string): void => {
  warm.mark(userId, lessonId);
  setWarmUpAt(userId, lessonId, 0);
};

// Where each unfinished warm-up was left, per user: `tonic.warmUpAt.<userId>`, { lessonId: question index }.
const atKey = (userId: string) => `tonic.warmUpAt.${userId}`;
function warmUpPositions(userId: string): Record<string, number> {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(atKey(userId)) ?? '{}');
    return raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, number>) : {};
  } catch {
    return {};
  }
}

/** The warm-up question to resume this lesson at (0: from the start). */
export function warmUpAt(userId: string, lessonId: string): number {
  const n = warmUpPositions(userId)[lessonId];
  return Number.isInteger(n) && n! > 0 ? n! : 0;
}

/** Remembers where a warm-up is; 0 forgets it. */
export function setWarmUpAt(userId: string, lessonId: string, index: number): void {
  const all = warmUpPositions(userId);
  if (index > 0) all[lessonId] = index;
  else delete all[lessonId];
  try {
    localStorage.setItem(atKey(userId), JSON.stringify(all));
  } catch {
    // Not persisted: the warm-up starts over next time.
  }
}

// Practised templates count too: a returning user on a new device has attempts but empty storage.
export function isLessonSeen(lesson: Lesson, seen: Set<string>, practiced: Set<string>): boolean {
  return seen.has(lesson.id) || lesson.exercises.some((t) => practiced.has(t));
}
