// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { loadContent } from '@tonic/content';
import type { AttemptRecord } from '@tonic/shared';
import { describe, expect, it } from 'vitest';
import { todayPlan } from '../src/practice/plan';
import { courseTemplates, isLessonDone, testedOutCourses, testOutTemplates } from '../src/progress/testOut';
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

const mastered = (templateId: string, skills: string[]): AttemptRecord[] =>
  skills.flatMap((sk) => run(Array<string>(20).fill(templateId), 20, 'm').map((a, i) => ({ ...a, id: `${a.id}${sk}`, skillIds: [sk], params: {}, key: ['C:major', 'D:major', 'E:major', 'F:major'][i % 4]!, timbre: i % 2 ? 'piano' : 'synth' })));

describe('testOutTemplates', () => {
  it("Melody's test-out never asks the anchor kinds (tonic-name, anchor hum)", () => {
    expect(courseTemplates('melody')).toEqual(expect.arrayContaining(['anchor-hum', 'tonic-name-all']));
    const asked = testOutTemplates('melody');
    expect(asked).not.toContain('anchor-hum');
    expect(asked).not.toContain('tonic-name-all');
    expect(asked.length).toBeGreaterThan(0);
  });
});

describe('Minor & modes test-out', () => {
  it('asks every graded template of the course (not the minor hum), and a 20-question run of them passes the course', () => {
    expect(courseTemplates('minor-modes')).toContain('hum-all-minor');
    const asked = testOutTemplates('minor-modes');
    expect(asked).toEqual([
      'mode-major-minor-cadence', 'deg-1-3-5-minor', 'deg-all-minor', 'key-sig-minor', 'mode-major-minor-phrase', 'dict-5-penta-minor',
      'deg-1-5-7-mixolydian', 'mode-major-mixolydian', 'deg-1-3-6-dorian', 'mode-minor-dorian', 'mode-which',
    ]);
    const templates = Array.from({ length: 20 }, (_, i) => asked[i % asked.length]!);
    expect([...testedOutCourses(run(templates, 18))]).toEqual(['minor-modes']);
    expect(testedOutCourses(run(templates, 17)).size).toBe(0);
  });
});

describe('Chords & progressions test-out', () => {
  it('asks the chord, triad and progression templates, never the tap-beat one, and a 20-question run passes the course', () => {
    expect(courseTemplates('chords')).toContain('tap-downbeat-band');
    const asked = testOutTemplates('chords');
    expect(asked).toEqual(['triad-major-minor', 'triad-all', 'chord-i-iv-v-vi', 'chord-diatonic', 'prog-loops-3', 'prog-loops-all', 'prog-cadences', 'chord-borrowed', 'prog-borrowed']);
    const templates = Array.from({ length: 20 }, (_, i) => asked[i % asked.length]!);
    expect([...testedOutCourses(run(templates, 18))]).toEqual(['chords']);
  });

  it("beat 1 over the band is its own skill: Melody's rhythm.downbeat mastered does not make chords-rhythm done", () => {
    const lesson = content.lessons.find((l) => l.id === 'chords-rhythm')!;
    expect(lesson.skills).toEqual(['rhythm.downbeat-band']);
    const practiced = new Set(['tap-downbeat', 'tap-downbeat-band']);
    expect(isLessonDone(lesson, new Map([['rhythm.downbeat', { mastered: true }]]), new Set(), new Set(), practiced)).toBe(false);
    expect(isLessonDone(lesson, new Map([['rhythm.downbeat-band', { mastered: true }]]), new Set(), new Set(), practiced)).toBe(true);
  });

  it('pitch anchors: humming the anchor (self-graded, one pitch) is not enough; naming home by ear finishes the lesson', () => {
    const lesson = content.lessons.find((l) => l.id === 'mel-anchors')!;
    const practiced = new Set(['anchor-hum', 'tonic-name-all']);
    expect(isLessonDone(lesson, new Map([['anchor.recall', { mastered: true }]]), new Set(), new Set(), practiced)).toBe(false);
    expect(isLessonDone(lesson, new Map([['anchor.recall', { mastered: true }], ['anchor.tonic-name', { mastered: true }]]), new Set(), new Set(), practiced)).toBe(true);
  });
});

describe('Real songs test-out', () => {
  it('asks the modulation templates, and a 20-question run passes the course', () => {
    const asked = testOutTemplates('real-songs');
    expect(asked).toEqual(['mod-whole-relative', 'mod-all']);
    const templates = Array.from({ length: 20 }, (_, i) => asked[i % asked.length]!);
    expect([...testedOutCourses(run(templates, 18))]).toEqual(['real-songs']);
  });
});

describe('testedOutCourses', () => {
  it('an unknown-course run is ignored', () => expect(testedOutCourses(run(Array<string>(20).fill('nope'), 20)).size).toBe(0));
  it('ungraded attempts do not count', () => {
    const r = run(same(20), 20).map((a, i) => (i < 5 ? { ...a, correct: null } : a));
    expect(testedOutCourses(r).size).toBe(0);
  });
  it('two runs under 20 do not combine', () => expect(testedOutCourses([...run(same(10), 10, 'a'), ...run(same(10), 10, 'b')]).size).toBe(0));
  it('18/20 passes', () => expect([...testedOutCourses(run(same(20), 18))]).toEqual([c1!.id]));
  it('17/20 fails', () => expect(testedOutCourses(run(same(20), 17)).size).toBe(0));
  it('19 attempts fail', () => expect(testedOutCourses(run(same(19), 19)).size).toBe(0));
  it('a run mixing two courses fails', () => expect(testedOutCourses(run([...same(10), ...Array<string>(10).fill(tpl(1))], 20)).size).toBe(0));
  it('a failed run (15/20) does not start the first lesson: the plan sends it to its page', () => {
    const plan = todayPlan(content, run(same(20), 15), 0, 0);
    expect(plan).toEqual({ items: [], newLessonId: c1!.lessons[0] });
  });
  it('skips tested-out lessons for the next lesson and the plan', () => {
    const out = testedOutCourses(run(same(20), 20));
    expect(content.courses[0]!.lessons).toContain(nextLessonId(new Map(), new Set(), new Set(), new Set()));
    const next = nextLessonId(new Map(), new Set(), out, new Set());
    expect(c1!.lessons).not.toContain(next);
    expect(c2!.lessons).toContain(next);
    expect(todayPlan(content, [], 20_000, 0, new Set(), out).newLessonId).toBe(next);
  });
  it('adds no new material from a tested-out course, even when its next lesson was practised', () => {
    const out = run(same(20), 20);
    const plan = todayPlan(content, out, 20_000, 0, new Set(), testedOutCourses(out));
    const c1Templates = new Set(c1!.lessons.flatMap((id) => content.lessons.find((l) => l.id === id)!.exercises));
    expect(plan.items.every((i) => !c1Templates.has(i.templateId))).toBe(true);
    expect(c1!.lessons).not.toContain(plan.newLessonId);
  });
  it('the fallback never reviews a tested-out course', () => {
    const out = run(same(20), 20);
    const lessons = c2!.lessons.map((id) => content.lessons.find((l) => l.id === id)!);
    const log = [...out, ...lessons.flatMap((l) => mastered(l.exercises[0]!, l.skills))];
    const plan = todayPlan({ ...content, courses: [c1!, c2!] }, log, 20_000 + 30, 0, new Set(), testedOutCourses(out));
    const c1Templates = new Set(c1!.lessons.flatMap((id) => content.lessons.find((l) => l.id === id)!.exercises));
    expect(plan.items.some((i) => c1Templates.has(i.templateId))).toBe(false);
  });
});
