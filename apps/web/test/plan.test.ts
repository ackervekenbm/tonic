import { loadContent } from '@tonic/content';
import type { AttemptRecord } from '@tonic/shared';
import { describe, expect, it } from 'vitest';
import { todayPlan } from '../src/practice/plan';

const content = loadContent();
const DAY = 86_400_000;
const D = 20_000; // a local day number (offset 0 = UTC)
let n = 0;
// 20 correct attempts on day `day` for each skill, over two keys and two timbres: mastered that day.
const master = (templateId: string, skills: string[], day = D) =>
  skills.flatMap((s) =>
    Array.from({ length: 20 }, (_, i): AttemptRecord => ({
      id: `018f0000-0000-7000-8000-${String(n++).padStart(12, '0')}`,
      skillIds: [s],
      templateId,
      contentVersion: 'abcdefabcdef',
      generatorVersion: 1,
      seed: i,
      params: {},
      key: i % 2 ? 'C:major' : 'D:major',
      timbre: i % 2 ? 'piano' : 'synth',
      answer: s.split('.')[1]!,
      correct: true,
      selfGrade: null,
      latencyMs: 1,
      clientTs: new Date(day * DAY + 3_600_000 + i * 1000).toISOString(),
    })),
  );
const L1 = master('deg-1-5-major', ['degree.1.major', 'degree.5.major']);
const L2 = master('deg-1-3-5-major', ['degree.1.major', 'degree.3.major', 'degree.5.major']);
const once = (templateId: string, skill: string, day = D) => master(templateId, [skill], day).slice(0, 1); // practised, not mastered

describe('todayPlan', () => {
  it('nothing practised yet (read or not): sent to the first lesson, for its warm-up', () =>
    expect(todayPlan(content, [], D, 0)).toEqual({ items: [], newLessonId: 'home-1-vs-5' }));

  it('lesson 1 practised, nothing mastered: lesson 1 for the whole session', () =>
    expect(todayPlan(content, once('deg-1-5-major', 'degree.1.major'), D, 0)).toEqual({
      items: [{ templateId: 'deg-1-5-major', count: 20 }],
      newLessonId: null,
    }));

  it('degrees 1 and 5 mastered and due, lesson 2 not practised yet: reviews, and the learner is sent to lesson 2', () =>
    expect(todayPlan(content, L1, D + 1, 0)).toEqual({
      items: [{ templateId: 'deg-1-5-major', count: 10 }],
      newLessonId: 'home-1-3-5',
    }));

  it('degrees 1 and 5 due, lesson 2 practised: review and new material share its template, as one item', () =>
    expect(todayPlan(content, [...L1, ...once('deg-1-3-5-major', 'degree.3.major')], D + 1, 0)).toEqual({
      items: [{ templateId: 'deg-1-3-5-major', count: 20 }],
      newLessonId: null,
    }));

  it('lesson 1 mastered, nothing due, lesson 2 waiting: no review session, the learner goes to lesson 2', () =>
    expect(todayPlan(content, L1, D, 0)).toEqual({ items: [], newLessonId: 'home-1-3-5' }));

  it('everything mastered, nothing due: interleaved review of every mastered lesson', () =>
    expect(todayPlan(content, [...L1, ...L2], D, 0)).toEqual({
      items: [
        { templateId: 'deg-1-5-major', count: 10 },
        { templateId: 'deg-1-3-5-major', count: 10 },
      ],
      newLessonId: null,
    }));
});
