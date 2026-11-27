import { loadContent } from '@tonic/content';
import type { AttemptRecord } from '@tonic/shared';
import { describe, expect, it } from 'vitest';
import { todayPlan } from '../src/practice/plan';
import { testedOutCourses } from '../src/progress/testOut';
import { nextLessonId } from '../src/progress/useMastery';

const content = loadContent();
const [c1, c2] = content.courses;
const tpl = (courseIdx: number) => content.lessons.find((l) => l.id === content.courses[courseIdx]!.lessons[0])!.exercises[0]!;
const run = (templates: string[], right: number, id = 'r1'): AttemptRecord[] =>
  templates.map((templateId, i) => ({
    id: `018f0000-0000-7000-8000-${String(i).padStart(12, '0')}`,
    skillIds: [],
    templateId,
    contentVersion: 'abcdefabcdef',
    generatorVersion: 1,
    seed: i,
    params: { testOut: id },
    key: 'C:major',
    timbre: 'piano',
    answer: 'x',
    correct: i < right,
    selfGrade: null,
    latencyMs: 1,
    clientTs: new Date(i * 1000).toISOString(),
  }));
const same = (n: number) => Array<string>(n).fill(tpl(0));

describe('testedOutCourses', () => {
  it('18/20 passes', () => expect([...testedOutCourses(run(same(20), 18))]).toEqual([c1!.id]));
  it('17/20 fails', () => expect(testedOutCourses(run(same(20), 17)).size).toBe(0));
  it('19 attempts fail', () => expect(testedOutCourses(run(same(19), 19)).size).toBe(0));
  it('a run mixing two courses fails', () => expect(testedOutCourses(run([...same(10), ...Array<string>(10).fill(tpl(1))], 20)).size).toBe(0));
  it('skips tested-out lessons for the next lesson and the plan', () => {
    const out = testedOutCourses(run(same(20), 20));
    expect(content.courses[0]!.lessons).toContain(nextLessonId(new Map(), new Set()));
    const next = nextLessonId(new Map(), new Set(), out);
    expect(c1!.lessons).not.toContain(next);
    expect(c2!.lessons).toContain(next);
    expect(todayPlan(content, [], 20_000, 0, new Set(), out).newLessonId).toBe(next);
  });
});
