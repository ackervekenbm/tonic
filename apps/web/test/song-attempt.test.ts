// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { loadContent } from '@tonic/content';
import { masteryOf } from '@tonic/engine';
import { AttemptRecord } from '@tonic/shared';
import { describe, expect, it } from 'vitest';
import { todayPlan } from '../src/practice/plan';
import { courseTemplates, testedOutCourses } from '../src/progress/testOut';
import { gradeSong, keyString, parseKey, SONG_SKILL, SONG_TEMPLATE, songAttempt } from '../src/songs/songAttempt';

const FP = 'ab'.repeat(32);
const arrays = (v: unknown): number[] =>
  Array.isArray(v) ? [v.length, ...v.flatMap(arrays)] : v && typeof v === 'object' ? Object.values(v).flatMap(arrays) : [];

describe('song attempts', () => {
  it('a self-graded answer is a valid AttemptRecord with correct: null, and holds nothing from the audio', () => {
    const a = songAttempt({ fingerprint: FP, tonic: 9, mode: 'minor', verifiedKey: null, grade: { selfGrade: 'close' }, latencyMs: 4000 });
    expect(AttemptRecord.safeParse(a).success).toBe(true);
    expect(a).toMatchObject({
      templateId: 'song-find-key',
      skillIds: ['song.tonic'],
      seed: 0,
      key: 'A:minor',
      answer: 'A:minor',
      timbre: 'song',
      correct: null,
      selfGrade: 'close',
      params: { song: FP.slice(0, 16), mode: 'minor', verified: false },
    });
    expect(Math.max(0, ...arrays(a.params))).toBeLessThanOrEqual(16);
  });

  it('against a verified key: auto-graded, the key in its params; Not sure is `A:?`', () => {
    const a = songAttempt({ fingerprint: FP, tonic: 9, mode: '?', verifiedKey: 'A:minor', grade: { correct: true }, latencyMs: 10 ** 9 });
    expect(AttemptRecord.safeParse(a).success).toBe(true);
    expect(a).toMatchObject({ key: 'A:?', answer: 'A:?', correct: true, selfGrade: null, latencyMs: 600000, params: { verified: true, verifiedKey: 'A:minor' } });
  });

  it('grades home first, then the mode unless Not sure', () => {
    const am = parseKey('A:minor')!;
    expect(gradeSong(9, 'minor', am)).toBe(true);
    expect(gradeSong(9, '?', am)).toBe(true);
    expect(gradeSong(9, 'major', am)).toBe(false);
    expect(gradeSong(0, 'major', am)).toBe(false);
    expect(gradeSong(7, 'major', parseKey('G:mixolydian')!)).toBe(false);
    // Modes compare exactly: Mixolydian is right only as Mixolydian, Dorian not as minor.
    expect(gradeSong(7, 'mixolydian', parseKey('G:mixolydian')!)).toBe(true);
    expect(gradeSong(2, 'minor', parseKey('D:dorian')!)).toBe(false);
    expect(gradeSong(2, 'dorian', parseKey('D:dorian')!)).toBe(true);
    expect(gradeSong(9, 'mixolydian', am)).toBe(false);
    // Answers logged before the modes still parse.
    expect(['A:minor', 'C:major', 'C#:minor', 'Db:major'].map(parseKey)).toEqual([{ tonic: 9, mode: 'minor' }, { tonic: 0, mode: 'major' }, { tonic: 1, mode: 'minor' }, { tonic: 1, mode: 'major' }]);
  });

  it('keys use the usual spelling and round-trip', () => {
    expect(keyString(1, 'minor')).toBe('C#:minor');
    expect(keyString(1, 'major')).toBe('Db:major');
    for (let pc = 0; pc < 12; pc++)
      for (const mode of ['major', 'minor', 'mixolydian', 'dorian'] as const) expect(parseKey(keyString(pc as never, mode))).toEqual({ tonic: pc, mode });
    expect(parseKey('H:minor')).toBeNull();
    expect(parseKey('A:locrian')).toBeNull();
  });

  it('counts for the song.tonic skill only, which is theory: never in Today, a review or a test-out', () => {
    const c = loadContent();
    expect(c.skills.find((s) => s.id === SONG_SKILL)?.mastery).toBe('theory');
    expect(c.templates.some((t) => t.id === SONG_TEMPLATE)).toBe(false);
    expect(c.lessons.some((l) => l.skills.includes(SONG_SKILL))).toBe(false);
    const many = Array.from({ length: 20 }, (_, i) => ({
      ...songAttempt({ fingerprint: FP, tonic: 9, mode: 'minor', verifiedKey: 'A:minor', grade: { correct: true }, latencyMs: 1, now: Date.UTC(2026, 0, 1) + Math.floor(i / 7) * 86_400_000 + i }), // over 3 days
      params: { song: FP.slice(0, 16), mode: 'minor', verified: true, verifiedKey: 'A:minor', testOut: 'x' },
    }));
    expect(masteryOf(many, SONG_SKILL, 'theory').mastered).toBe(true);
    const day = Math.floor(Date.UTC(2026, 0, 30) / 86_400_000);
    const plan = todayPlan(c, many, day, 0);
    expect(plan.items.map((i) => i.templateId)).not.toContain(SONG_TEMPLATE);
    expect(plan.newLessonId).toBe('nk-keyboard');
    expect(testedOutCourses(many).size).toBe(0);
    for (const course of c.courses) expect(courseTemplates(course.id)).not.toContain(SONG_TEMPLATE);
  });
});
