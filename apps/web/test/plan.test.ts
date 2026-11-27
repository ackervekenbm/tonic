import { loadContent } from '@tonic/content';
import { generateDegreeId, keyId, masteryOf, type DegreeIdParams } from '@tonic/engine';
import type { AttemptRecord } from '@tonic/shared';
import { describe, expect, it } from 'vitest';
import { stagedTimbres, stageTimbres, todayPlan } from '../src/practice/plan';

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

const ALL = ['piano', 'synth', 'organ', 'pluck'] as const;
const at = (trials: number, accuracy: number) => ({ trials, accuracy, keys: 2, timbres: 1, mastered: false });
// `right` of `total` answers on `skill`, all on piano (a learner before staging widens).
const answers = (templateId: string, skill: string, total: number, right: number) =>
  master(templateId, [skill]).slice(0, total).map((a, i) => ({ ...a, timbre: 'piano' as const, correct: i < right }));
const timbresOf = (items: { templateId: string; timbres?: readonly string[] }[], templateId: string) => {
  const t = content.templates.find((t) => t.id === templateId)!;
  const params = { ...t.params, timbres: items.find((i) => i.templateId === templateId)!.timbres ?? t.params.timbres } as DegreeIdParams;
  return new Set(Array.from({ length: 20 }, (_, seed) => generateDegreeId(templateId, params, seed).timbre));
};

describe('timbre staging', () => {
  it('piano only while a skill has fewer than 10 trials or is under 80%, every timbre after', () => {
    expect(stagedTimbres(undefined, [...ALL])).toEqual(['piano']);
    expect(stagedTimbres(at(9, 1), [...ALL])).toEqual(['piano']);
    expect(stagedTimbres(at(12, 0.75), [...ALL])).toEqual(['piano']);
    expect(stagedTimbres(at(10, 0.8), [...ALL])).toEqual([...ALL]);
  });

  it('templates offer all four timbres', () =>
    content.templates.forEach((t) => expect(t.params.timbres).toEqual([...ALL])));

  it('a new skill: only piano over 20 seeded questions', () =>
    expect(timbresOf(stageTimbres(content, [{ templateId: 'deg-1-5-major', count: 20 }], []), 'deg-1-5-major')).toEqual(new Set(['piano'])));

  it('every skill of the template at 85% over 12 trials: more than one timbre appears', () => {
    const attempts = [...answers('deg-1-5-major', 'degree.1.major', 12, 11), ...answers('deg-1-5-major', 'degree.5.major', 12, 11)];
    expect(masteryOf(attempts, 'degree.1.major').accuracy).toBeGreaterThan(0.8);
    expect(timbresOf(stageTimbres(content, [{ templateId: 'deg-1-5-major', count: 20 }], attempts), 'deg-1-5-major').size).toBeGreaterThan(1);
  });

  it('a template widens only when every one of its skills qualifies', () => {
    // Degrees 1 and 5 are going well, degree 3 is new: lesson 2 stays on piano, lesson 1 widens.
    const attempts = [...answers('deg-1-5-major', 'degree.1.major', 12, 12), ...answers('deg-1-5-major', 'degree.5.major', 12, 12)];
    const items = stageTimbres(content, [{ templateId: 'deg-1-5-major', count: 10 }, { templateId: 'deg-1-3-5-major', count: 10 }], attempts);
    expect(items).toEqual([
      { templateId: 'deg-1-5-major', count: 10, timbres: [...ALL] },
      { templateId: 'deg-1-3-5-major', count: 10, timbres: ['piano'] },
    ]);
  });

  it('a learner answering everything right still reaches mastery: piano first, then mixed', () => {
    const tpl = content.templates.find((t) => t.id === 'deg-1-5-major')!;
    const log: AttemptRecord[] = [];
    let seed = 0;
    for (let session = 0; session < 10 && !['1', '5'].every((d) => masteryOf(log, `degree.${d}.major`).mastered); session++) {
      const [item] = stageTimbres(content, [{ templateId: tpl.id, count: 10 }], log); // staged once per session
      for (let i = 0; i < item!.count; i++) {
        const q = generateDegreeId(tpl.id, { ...tpl.params, timbres: item!.timbres! } as DegreeIdParams, seed++);
        log.push({ ...master(tpl.id, [q.skillIds[0]!])[0]!, key: keyId(q.key), timbre: q.timbre, answer: q.answer, clientTs: new Date(D * DAY + seed * 1000).toISOString() });
      }
    }
    expect(new Set(log.slice(0, 10).map((a) => a.timbre))).toEqual(new Set(['piano']));
    expect(masteryOf(log, 'degree.1.major').mastered).toBe(true);
    expect(masteryOf(log, 'degree.5.major').mastered).toBe(true);
  });
});
