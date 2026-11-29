// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import type { Lesson } from '@tonic/content';

const key = (userId: string) => `tonic.seen.${userId}`;
// Seen this page load, per user: a failed save must not send practice back to the lesson page.
const memory = new Map<string, Set<string>>();
/** Test-only: forget this page load's seen lessons. */
export const _resetSeen = () => memory.clear();
const remembered = (userId: string) => [...(memory.get(userId) ?? [])];

// Storage can throw (private mode, blocked site data); fall back to what this page load has seen.
export function seenLessons(userId: string): Set<string> {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(key(userId)) ?? '[]');
    return new Set([...(Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : []), ...remembered(userId)]);
  } catch {
    return new Set(remembered(userId));
  }
}

export function markSeen(userId: string, lessonId: string): void {
  memory.set(userId, (memory.get(userId) ?? new Set<string>()).add(lessonId));
  try {
    const seen = seenLessons(userId).add(lessonId);
    localStorage.setItem(key(userId), JSON.stringify([...seen]));
  } catch {
    // Not persisted: seen until reload, and for good once it gets practised.
  }
}

// Practised templates count too: a returning user on a new device has attempts but empty storage.
export function isLessonSeen(lesson: Lesson, seen: Set<string>, practiced: Set<string>): boolean {
  return seen.has(lesson.id) || lesson.exercises.some((t) => practiced.has(t));
}
