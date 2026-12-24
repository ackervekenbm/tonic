// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { describe, expect, it } from 'vitest';
import { content } from '../src/practice/usePracticeSession';
import { todayList, type LessonProgress } from '../src/progress/lessonProgress';

const [a, b, c, d] = content.lessons.map((l) => l.id) as [string, string, string, string];
const p = (over: Partial<LessonProgress>): LessonProgress => ({ step: 'not-started', recent: null, ready: false, retestsDone: 0, due: null, nextDay: null, ...over });
const passed = (nextDay: number, due: LessonProgress['due'] = 'retest') => p({ step: 'passed', due, nextDay });

describe('todayList', () => {
  it('lists every due check, oldest first', () => {
    const m = new Map([[a, passed(30)], [b, passed(10, 'review')], [c, passed(20)], [d, p({})]]);
    expect(todayList(content, m).checks).toEqual([{ lesson: b, kind: 'review' }, { lesson: c, kind: 'retest' }, { lesson: a, kind: 'retest' }]);
  });

  it('the next step: read when unseen, test when ready, else practise; null once all are passed', () => {
    const done = new Map(content.lessons.map((l) => [l.id, p({ step: 'done' })]));
    expect(todayList(content, new Map(done).set(b, p({}))).next).toEqual({ lesson: b, action: 'read' });
    expect(todayList(content, new Map(done).set(b, p({})), new Set([b])).next).toEqual({ lesson: b, action: 'practise' });
    expect(todayList(content, new Map(done).set(b, p({ step: 'practising' }))).next).toEqual({ lesson: b, action: 'practise' });
    expect(todayList(content, new Map(done).set(b, p({ step: 'practising', ready: true }))).next).toEqual({ lesson: b, action: 'test' });
    expect(todayList(content, done).next).toBeNull();
  });
});
