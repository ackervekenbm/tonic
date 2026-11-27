import type { Lesson } from '@tonic/content';

const key = (userId: string) => `tonic.seen.${userId}`;

// Storage can throw (private mode, blocked site data); fall back to "nothing seen".
export function seenLessons(userId: string): Set<string> {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(key(userId)) ?? '[]');
    return new Set(Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}

export function markSeen(userId: string, lessonId: string): void {
  try {
    const seen = seenLessons(userId).add(lessonId);
    localStorage.setItem(key(userId), JSON.stringify([...seen]));
  } catch {
    // Not persisted; the lesson still counts as seen if it gets practised.
  }
}

// Practised templates count too: a returning user on a new device has attempts but empty storage.
export function isLessonSeen(lesson: Lesson, seen: Set<string>, practiced: Set<string>): boolean {
  return seen.has(lesson.id) || lesson.exercises.some((t) => practiced.has(t));
}
