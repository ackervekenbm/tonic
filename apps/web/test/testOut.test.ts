// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { loadContent } from '@tonic/content';
import type { AttemptRecord } from '@tonic/shared';
import { describe, expect, it } from 'vitest';
import { courseTemplates, isLessonDone, testedOutCourses, testOutTemplates } from '../src/progress/testOut';

const content = loadContent();
const [c1] = content.courses;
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
    expect(isLessonDone(lesson, new Map([['rhythm.downbeat', { passed: true }]]), new Set(), new Set(), practiced)).toBe(false);
    expect(isLessonDone(lesson, new Map([['rhythm.downbeat-band', { passed: true }]]), new Set(), new Set(), practiced)).toBe(true);
  });

  it('pitch anchors: humming the anchor (self-graded, one pitch) is not enough; naming home by ear finishes the lesson', () => {
    const lesson = content.lessons.find((l) => l.id === 'mel-anchors')!;
    const practiced = new Set(['anchor-hum', 'tonic-name-all']);
    expect(isLessonDone(lesson, new Map([['anchor.recall', { passed: true }]]), new Set(), new Set(), practiced)).toBe(false);
    expect(isLessonDone(lesson, new Map([['anchor.recall', { passed: true }], ['anchor.tonic-name', { passed: true }]]), new Set(), new Set(), practiced)).toBe(true);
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
});
