// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Lesson } from '@tonic/content';
import { _resetSeen, isLessonSeen, markSeen, markWarmedUp, seenLessons, warmedUpLessons } from '../src/progress/seen';

const lesson = { id: 'l1', exercises: ['t1', 't2'] } as unknown as Lesson;

beforeEach(_resetSeen);

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('seen lessons', () => {
  it('remembers a seen lesson per user', () => {
    markSeen('u1', 'l1');
    expect(seenLessons('u1').has('l1')).toBe(true);
    expect(seenLessons('u2').has('l1')).toBe(false);
  });

  it('counts a lesson with practised templates as seen on a fresh device', () => {
    expect(isLessonSeen(lesson, new Set(), new Set(['t2']))).toBe(true);
    expect(isLessonSeen(lesson, new Set(), new Set(['other']))).toBe(false);
    expect(isLessonSeen(lesson, new Set(['l1']), new Set())).toBe(true);
  });

  it('swallows storage errors', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(() => markSeen('u1', 'l1')).not.toThrow();
    expect(seenLessons('u1').has('l1')).toBe(true); // kept in memory, so practice doesn't bounce back to the lesson
    expect(seenLessons('u2').has('l1')).toBe(false);
  });
});

describe('warmed-up lessons', () => {
  it('are kept apart from seen ones, per user', () => {
    markWarmedUp('u1', 'l1');
    expect(warmedUpLessons('u1').has('l1')).toBe(true);
    expect(warmedUpLessons('u2').has('l1')).toBe(false);
    expect(seenLessons('u1').has('l1')).toBe(false);
  });
});
