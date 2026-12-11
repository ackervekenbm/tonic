// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { loadContent, type ExerciseTemplate } from '@tonic/content';
import { generateDegreeId, keyId, masteryOf } from '@tonic/engine';
import type { AttemptRecord } from '@tonic/shared';
import { describe, expect, it } from 'vitest';
import { restage, runPlan, stagedQuestion, stagedTimbres, stageTimbres, todayPlan, type PlanItem } from '../src/practice/plan';

const all = loadContent();
// The rules below are told with Finding home's first two lessons alone.
const found = all.courses.find((c) => c.id === 'finding-home')!;
const home = { ...found, lessons: found.lessons.slice(0, 2) };
const content = { ...all, courses: [home], lessons: all.lessons.filter((l) => home.lessons.includes(l.id)) };
const DAY = 86_400_000;
const D = 20_000; // a local day number (offset 0 = UTC)
let n = 0;
// 20 correct attempts for each skill, over four keys and two timbres, on `day` and the two days before: mastered on `day`.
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
      key: ['C:major', 'D:major', 'E:major', 'F:major'][i % 4]!,
      timbre: i % 2 ? 'piano' : 'synth',
      answer: s.split('.')[1]!,
      correct: true,
      selfGrade: null,
      latencyMs: 1,
      clientTs: new Date((day - 2 + Math.floor(i / 7)) * DAY + 3_600_000 + i * 1000).toISOString(),
    })),
  );
const L1 = master('deg-1-5-major', ['home.1-vs-5']);
const L2 = master('deg-1-3-5-major', ['degree.1.major', 'degree.3.major', 'degree.5.major']);
const once = (templateId: string, skill: string, day = D) => master(templateId, [skill], day).slice(0, 1); // practised, not mastered

describe('todayPlan', () => {
  it('theory skills never fall due: no audio review for them', () => {
    const theory = { ...content, skills: content.skills.map((s) => ({ ...s, mastery: 'theory' as const })) };
    expect(todayPlan(theory, L1, D + 1, 0)).toEqual({ items: [], newLessonId: 'home-1-3-5' });
  });

  it('a lesson without skills is next until it is seen', () => {
    const reading = { id: 'reading', title: 'Reading', pages: [], exercises: [], skills: [] };
    const withReading = { ...content, lessons: [content.lessons[0]!, reading, ...content.lessons.slice(1)] };
    expect(todayPlan(withReading, L1, D, 0).newLessonId).toBe('reading');
    expect(todayPlan(withReading, L1, D, 0, new Set(['reading'])).newLessonId).toBe('home-1-3-5');
  });

  it('a new learner starts with Notes & keyboard', () => expect(todayPlan(all, [], D, 0).newLessonId).toBe('nk-keyboard'));

  it('nothing practised yet (read or not): sent to the first lesson, for its warm-up', () =>
    expect(todayPlan(content, [], D, 0)).toEqual({ items: [], newLessonId: 'home-1-vs-5' }));

  it('lesson 1 practised, nothing mastered: lesson 1 for the whole session', () =>
    expect(todayPlan(content, once('deg-1-5-major', 'home.1-vs-5'), D, 0)).toEqual({
      items: [{ templateId: 'deg-1-5-major', count: 20 }],
      newLessonId: null,
    }));

  it('degrees 1 and 5 mastered and due, lesson 2 not practised yet: reviews, and the learner is sent to lesson 2', () =>
    expect(todayPlan(content, L1, D + 1, 0)).toEqual({
      items: [{ templateId: 'deg-1-5-major', count: 10 }],
      newLessonId: 'home-1-3-5',
    }));

  it('home or fifth due, lesson 2 practised: its review from its own template, then lesson 2', () =>
    expect(todayPlan(content, [...L1, ...once('deg-1-3-5-major', 'degree.3.major')], D + 1, 0)).toEqual({
      items: [
        { templateId: 'deg-1-5-major', count: 10 },
        { templateId: 'deg-1-3-5-major', count: 10 },
      ],
      newLessonId: null,
    }));

  it('home or fifth is a stepping stone: no review of it once degrees 1 and 5 are mastered among more choices', () => {
    const items = todayPlan(content, [...L1, ...L2], D + 1, 0).items.map((i) => i.templateId);
    expect(items).not.toContain('deg-1-5-major');
    expect(items).toContain('deg-1-3-5-major');
  });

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

// One real (not test-out) hum attempt: the hum lesson counts as practised.
const hummed = () => master('hum-1-3-5', ['degree.1.major']).slice(0, 1);
// One real attempt per template: a lesson with exercises is done only once one of its own is practised.
const tried = (...templateIds: string[]) => templateIds.flatMap((t) => master(t, [t === 'deg-1-5-major' ? 'home.1-vs-5' : 'degree.1.major']).slice(0, 1));
// Lesson 1 passed (its own ability) and one real answer in each later lesson's template.
const toAllDegrees = () => [...L1, ...tried('deg-1-3-5-major', 'deg-1-to-5-major')];

describe('the full Finding home course', () => {
  const full = { ...all, courses: [found], lessons: all.lessons.filter((l) => found.lessons.includes(l.id)) };
  const degrees = ['1', '2', '3', '4', '5', '6', '7'].map((d) => `degree.${d}.major`);

  it('never reviews a self-graded (hum) template, nor offers one when everything is learnt', () => {
    const hum = (items: { templateId: string }[]) => items.filter((i) => i.templateId.startsWith('hum-'));
    expect(hum(todayPlan(full, [...master('deg-all-major', degrees), ...hummed(), ...toAllDegrees()], D + 1, 0, new Set(['home-major-scale'])).items)).toEqual([]);
    // Finding home up to the hum lesson, everything mastered and nothing due: the fallback session.
    const three = { ...found, lessons: found.lessons.slice(0, 3) };
    const upToHum = { ...all, courses: [three], lessons: all.lessons.filter((l) => three.lessons.includes(l.id)) };
    expect(todayPlan(upToHum, [...master('deg-1-3-5-major', ['degree.1.major', 'degree.3.major', 'degree.5.major']), ...hummed(), ...L1], D, 0).items.map((i) => i.templateId)).toEqual([
      'deg-1-5-major', 'deg-1-3-5-major',
    ]);
    // Due after the hum lesson: reviewed from the latest lesson that has a listening template.
    expect(todayPlan(upToHum, [...master('deg-1-3-5-major', ['degree.1.major', 'degree.3.major', 'degree.5.major']), ...hummed(), ...L1], D + 1, 0).items).toEqual([
      { templateId: 'deg-1-3-5-major', count: 10 },
    ]);
  });

  it('1, 3 and 5 mastered but never hummed: the hum lesson is next, opened on its page', () => {
    const three = { ...found, lessons: found.lessons.slice(0, 3) };
    const upToHum = { ...all, courses: [three], lessons: all.lessons.filter((l) => three.lessons.includes(l.id)) };
    const attempts = [...master('deg-1-3-5-major', ['degree.1.major', 'degree.3.major', 'degree.5.major']), ...L1];
    expect(todayPlan(upToHum, attempts, D, 0)).toEqual({ items: [], newLessonId: 'home-hum' });
    // A test-out hum attempt doesn't count as practising it.
    const testOut = hummed().map((a) => ({ ...a, params: { testOut: 'run' } }));
    expect(todayPlan(upToHum, [...attempts, ...testOut], D, 0).newLessonId).toBe('home-hum');
  });

  it('once degrees 6 and 7 are learnt, due degree reviews come from the all-degrees template; the next lesson is key signatures', () =>
    expect(todayPlan(full, [...master('deg-all-major', degrees), ...hummed(), ...toAllDegrees()], D + 1, 0, new Set(['home-major-scale']))).toEqual({
      items: [{ templateId: 'deg-all-major', count: 10 }],
      newLessonId: 'home-key-signatures',
    }));
});

describe('after Finding home', () => {
  it('every Finding home skill mastered, the hum lesson practised and the scale read: Melody\'s first lesson is next', () => {
    const skills = all.skills.filter((s) => all.lessons.some((l) => found.lessons.includes(l.id) && l.skills.includes(s.id))).map((s) => s.id);
    const own = tried(...all.lessons.filter((l) => found.lessons.includes(l.id)).flatMap((l) => l.exercises.slice(0, 1)));
    expect(todayPlan(all, [...master('deg-all-major', skills), ...own], D, 0, new Set(['home-major-scale']), new Set(['notes-keyboard'])).newLessonId).toBe('mel-first-phrases');
  });

  // Melody's lessons share skills: mastering one elsewhere doesn't skip a lesson's own theory and exercises.
  const melody = all.courses.find((c) => c.id === 'melody')!;
  const mel = { ...all, courses: [melody], lessons: all.lessons.filter((l) => melody.lessons.includes(l.id)) };
  const phrases = (templateId: string, skill: string) => master(templateId, [skill]).map((a) => ({ ...a, answer: '1-3-1' }));

  it('melody.short mastered on dict-3-135 alone: mel-intervals is next, opened on its page', () =>
    expect(todayPlan(mel, phrases('dict-3-135', 'melody.short'), D, 0).newLessonId).toBe('mel-intervals'));

  it('melody.long mastered on dict-9-12 alone: mel-long is next', () => {
    const before = [...phrases('dict-3-135', 'melody.short'), ...tried('dict-4-all'), ...phrases('dict-5-penta', 'melody.pentatonic'), ...phrases('dict-6-8', 'melody.medium')];
    expect(todayPlan(mel, [...before, ...phrases('dict-9-12', 'melody.long')], D, 0).newLessonId).toBe('mel-long');
  });

  it('a Finding home learner who practised its first two lessons is unaffected', () =>
    expect(todayPlan({ ...all, courses: [found], lessons: all.lessons.filter((l) => found.lessons.includes(l.id)) }, [...L1, ...L2], D, 0).newLessonId).toBe('home-hum'));
});

describe('theory templates', () => {
  // Lesson 1 also names its keys: a theory template beside its ear one.
  const names = { id: 'names', kind: 'note-name' as const, params: { set: 'naturals' as const, range: [48, 71] as [number, number] }, questionCount: 5 };
  const mixed = {
    ...content,
    skills: [...content.skills, { id: 'notes.naturals', title: 'Names', mastery: 'theory' as const }],
    templates: [...content.templates, names],
    lessons: content.lessons.map((l, i) => (i ? l : { ...l, exercises: [...l.exercises, 'names'], skills: [...l.skills, 'notes.naturals'] })),
  };
  const L1n = [...L1, ...master('names', ['notes.naturals'])];

  it('a review takes only the ear templates of a lesson that mixes both', () =>
    expect(todayPlan(mixed, L1n, D + 1, 0)).toEqual({ items: [{ templateId: 'deg-1-5-major', count: 10 }], newLessonId: 'home-1-3-5' }));

  it('the everything-learnt session leaves theory templates out', () =>
    expect(todayPlan(mixed, [...L1n, ...L2], D, 0).items.map((i) => i.templateId)).toEqual(['deg-1-5-major', 'deg-1-3-5-major']));

  it('everything learnt and only theory left to review: an empty plan, as when there is nothing to do', () => {
    const theoryOnly = { ...mixed, lessons: [{ ...mixed.lessons[0]!, exercises: ['names'], skills: ['notes.naturals'] }] };
    expect(todayPlan(theoryOnly, L1n, D, 0)).toEqual({ items: [], newLessonId: null });
  });

  it('the lesson being learnt keeps its theory template', () =>
    expect(todayPlan(mixed, once('deg-1-5-major', 'home.1-vs-5'), D, 0).items.map((i) => i.templateId)).toEqual(['deg-1-5-major', 'names']));
});

describe('staging other kinds', () => {
  it('compare, step-size, chord-id (in a mode too), triad-quality, bass degree-id, dictation, mode-id and tap-beat: a piano-only question differs only in timbre', () => {
    const templates: ExerciseTemplate[] = [
      { id: 'cmp', kind: 'compare', params: { intervals: [1, 12], register: [48, 72], timbres: [...ALL] }, questionCount: 1 },
      { id: 'step', kind: 'step-size', params: { register: [48, 72], timbres: [...ALL] }, questionCount: 1 },
      { id: 'chords', kind: 'chord-id', params: { chords: ['I', 'IV', 'V'], register: [48, 72], timbres: [...ALL] }, questionCount: 1 },
      { id: 'chords-minor', kind: 'chord-id', params: { chords: ['i', 'iv', 'V', 'bVI', 'bVII'], mode: 'minor', register: [48, 72], timbres: [...ALL] }, questionCount: 1 },
      { id: 'triads', kind: 'triad-quality', params: { qualities: ['major', 'minor', 'diminished', 'augmented'], register: [48, 72], timbres: [...ALL] }, questionCount: 1 },
      { id: 'bass', kind: 'degree-id', params: { mode: 'major', degrees: ['1', '4', '5'], register: [48, 72], timbres: [...ALL], voice: 'bass' }, questionCount: 1 },
      { id: 'dict', kind: 'dictation', params: { length: [9, 16], degrees: ['1', '2', '3', '4', '5'], start: 'any', maxLeap: 2, register: [48, 76], timbres: [...ALL], skill: 'melody.long' }, questionCount: 1 },
      { id: 'modes', kind: 'mode-id', params: { modes: ['major', 'minor'], material: 'phrase', register: [48, 76], timbres: [...ALL] }, questionCount: 1 },
      { id: 'tap', kind: 'tap-beat', params: { target: 'phrase-end', bpm: [70, 110], bars: 5, register: [48, 76], timbres: [...ALL] }, questionCount: 1 },
    ];
    for (const t of templates)
      for (let seed = 0; seed < 50; seed++) {
        const full = stagedQuestion(t, [], seed);
        const piano = stagedQuestion(t, [full.skillIds[0]!], seed);
        expect({ ...piano, timbre: full.timbre, params: full.params }).toEqual(full);
        expect(piano.timbre).toBe('piano');
        expect((piano.params as { timbres: unknown }).timbres).toEqual(['piano']);
      }
  });

  it('stageTimbres asks the registry for a kind\'s skills', () => {
    const step = { id: 'step', kind: 'step-size' as const, params: { register: [48, 72] as [number, number], timbres: [...ALL] }, questionCount: 1 };
    const withStep = { ...content, templates: [...content.templates, step] };
    expect(stageTimbres(withStep, [{ templateId: 'step', count: 5 }], [])).toEqual([{ templateId: 'step', count: 5, pianoOnly: ['step.half', 'step.whole'] }]);
  });
});

const ALL = ['piano', 'synth', 'organ', 'pluck'] as const;
const at = (trials: number, accuracy: number) => ({ trials, accuracy, keys: 2, timbres: 1, passed: false, days: 1, mastered: false });
// `right` of `total` answers on `skill`, all on piano (a learner before staging widens).
const answers = (templateId: string, skill: string, total: number, right: number) =>
  master(templateId, [skill]).slice(0, total).map((a, i) => ({ ...a, timbre: 'piano' as const, correct: i < right }));
type DegreeTemplate = Extract<ExerciseTemplate, { kind: 'degree-id' }>;
const tpl = (id: string) => content.templates.find((t) => t.id === id)! as DegreeTemplate;
// The timbres heard over 40 seeded questions of `templateId`, per asked skill, staged as `items` says.
const heard = (items: PlanItem[], templateId: string) => {
  const by = new Map<string, Set<string>>();
  for (let seed = 0; seed < 40; seed++) {
    const q = stagedQuestion(tpl(templateId), items.find((i) => i.templateId === templateId)!.pianoOnly, seed);
    by.set(q.skillIds[0]!, (by.get(q.skillIds[0]!) ?? new Set()).add(q.timbre!));
  }
  return by;
};

describe('timbre staging', () => {
  it('piano only while a skill has fewer than 10 trials or is under 80%, every timbre after', () => {
    expect(stagedTimbres(undefined, [...ALL])).toEqual(['piano']);
    expect(stagedTimbres(at(9, 1), [...ALL])).toEqual(['piano']);
    expect(stagedTimbres(at(12, 0.75), [...ALL])).toEqual(['piano']);
    expect(stagedTimbres(at(10, 0.8), [...ALL])).toEqual([...ALL]);
  });

  it('templates offer all four timbres, but the keyboard course plays piano only', () =>
    all.templates.forEach(
      (t) => 'timbres' in t.params && expect(t.params.timbres, t.id).toEqual(['compare-wide', 'compare-close', 'step-size'].includes(t.id) ? ['piano'] : [...ALL]),
    ));

  it('a new skill: only piano', () =>
    heard(stageTimbres(content, [{ templateId: 'deg-1-5-major', count: 20 }], []), 'deg-1-5-major').forEach((t) => expect(t).toEqual(new Set(['piano']))));

  it('a skill at 85% over 12 trials: more than one timbre appears', () => {
    const attempts = answers('deg-1-5-major', 'home.1-vs-5', 12, 11);
    expect(masteryOf(attempts, 'home.1-vs-5').accuracy).toBeGreaterThan(0.8);
    expect(heard(stageTimbres(content, [{ templateId: 'deg-1-5-major', count: 20 }], attempts), 'deg-1-5-major').get('home.1-vs-5')!.size).toBeGreaterThan(1);
  });

  it('per question: a skill going well hears every timbre, a new one in the same template stays on piano', () => {
    // Degrees 1 and 5 are going well, degree 3 is new.
    const attempts = [...answers('deg-1-3-5-major', 'degree.1.major', 12, 12), ...answers('deg-1-3-5-major', 'degree.5.major', 12, 12)];
    const items = stageTimbres(content, [{ templateId: 'deg-1-5-major', count: 10 }, { templateId: 'deg-1-3-5-major', count: 10 }], attempts);
    expect(items).toEqual([
      { templateId: 'deg-1-5-major', count: 10, pianoOnly: ['home.1-vs-5'] }, // its own ability, new
      { templateId: 'deg-1-3-5-major', count: 10, pianoOnly: ['degree.3.major'] },
    ]);
    const lesson2 = heard(items, 'deg-1-3-5-major');
    expect(lesson2.get('degree.3.major')).toEqual(new Set(['piano']));
    expect(lesson2.get('degree.1.major')!.size).toBeGreaterThan(1);
    expect(lesson2.get('degree.5.major')!.size).toBeGreaterThan(1);
  });

  it('a piano-only question keeps the key and answer of the full-timbre one from the same seed', () => {
    const t = tpl('deg-1-3-5-major');
    for (let seed = 0; seed < 50; seed++) {
      const full = generateDegreeId(t.id, t.params, seed);
      const piano = stagedQuestion(t, [full.skillIds[0]!], seed);
      expect([piano.key, piano.answer, piano.timbre]).toEqual([full.key, full.answer, 'piano']);
      expect((piano.params as { timbres: unknown }).timbres).toEqual(['piano']);
    }
  });

  it('mixed abilities over many sessions: home or fifth stays mastered while degree 3 is at ~70%', () => {
    const log: AttemptRecord[] = [];
    let seed = 0;
    const play = (items: PlanItem[], p3: number, day: number) =>
      items.forEach((item) => {
        for (let i = 0; i < item.count; i++) {
          const q = stagedQuestion(tpl(item.templateId), item.pianoOnly, seed++);
          const correct = q.answer !== '3' || seed % 10 < p3 * 10;
          log.push({ ...master(item.templateId, q.skillIds)[0]!, key: keyId(q.key!), timbre: q.timbre!, answer: q.answer, correct, clientTs: new Date(day * DAY + seed * 60_000).toISOString() });
        }
      });
    for (let s = 0; s < 10 && !masteryOf(log, 'home.1-vs-5').mastered; s++)
      play(stageTimbres(content, [{ templateId: 'deg-1-5-major', count: 20 }], log), 1, D - 10 + s); // a session a day
    play(stageTimbres(content, [{ templateId: 'deg-1-3-5-major', count: 10 }], log), 0.7, D); // lesson 2's first session
    for (let day = 1; day <= 8; day++) {
      const plan = todayPlan(content, log, D + day, 0);
      expect(plan.newLessonId).toBeNull(); // lesson 1 never comes back
      play(stageTimbres(content, plan.items, log), 0.7, D + day);
      expect(masteryOf(log, 'home.1-vs-5').mastered).toBe(true);
      expect(masteryOf(log, 'degree.3.major').mastered).toBe(false);
    }
  });

  it('a learner answering everything right still reaches mastery: piano first, then mixed', () => {
    const tpl = content.templates.find((t) => t.id === 'deg-1-5-major')! as DegreeTemplate;
    const log: AttemptRecord[] = [];
    let seed = 0;
    for (let session = 0; session < 10 && !masteryOf(log, 'home.1-vs-5').mastered; session++) {
      const [item] = stageTimbres(content, [{ templateId: tpl.id, count: 10 }], log); // staged once per session
      for (let i = 0; i < item!.count; i++) {
        const q = stagedQuestion(tpl, item!.pianoOnly, seed++);
        log.push({ ...master(tpl.id, [q.skillIds[0]!])[0]!, key: keyId(q.key!), timbre: q.timbre!, answer: q.answer, clientTs: new Date((D + session) * DAY + seed * 1000).toISOString() }); // a session a day
      }
    }
    expect(new Set(log.slice(0, 10).map((a) => a.timbre))).toEqual(new Set(['piano']));
    expect(masteryOf(log, 'home.1-vs-5').mastered).toBe(true);
  });
});

describe('restage', () => {
  const t = content.templates.find((x) => x.id === 'deg-1-5-major')!;
  const plan: PlanItem[] = [{ templateId: t.id, count: 20, pianoOnly: ['degree.1.major', 'degree.5.major'] }];
  // Seeds whose question would play on another instrument unstaged.
  const seeds = Array.from({ length: 200 }, (_, i) => i + 1).filter((s) => generateDegreeId(t.id, t.params as never, s).timbre !== 'piano').slice(0, 4);
  const qs = seeds.map((s) => stagedQuestion(t, plan[0]!.pianoOnly, s));
  const answers = (n: number, right: number) => Array.from({ length: n }, (_, i) => ({ skillIds: [qs[0]!.skillIds[0]!], correct: i < right }));
  const skillOf0 = qs[0]!.skillIds[0]!;

  it('opens a skill to every instrument from `from` on once the session has 10 of its answers at 8 in 10', () => {
    const out = restage(qs, 1, answers(10, 8), plan, () => t);
    expect(out[0]).toBe(qs[0]); // before `from`: untouched
    for (const [i, q] of out.entries()) {
      if (i === 0 || q.skillIds[0] !== skillOf0) continue;
      expect(q.timbre).not.toBe('piano');
      expect(q.prompt.map((e) => e.midi)).toEqual(qs[i]!.prompt.map((e) => e.midi)); // same question, other instrument
    }
  });

  it('keeps piano under 10 answers, under 8 in 10, or for a skill not staged', () => {
    expect(restage(qs, 0, answers(9, 9), plan, () => t)).toBe(qs);
    expect(restage(qs, 0, answers(10, 7), plan, () => t)).toBe(qs);
    expect(restage(qs, 0, answers(10, 10), [{ ...plan[0]!, pianoOnly: [] }], () => t)).toBe(qs);
  });
});

describe('runPlan', () => {
  const lesson = (id: string) => all.lessons.find((l) => l.id === id)!;
  const total = (items: PlanItem[]) => items.reduce((n, i) => n + i.count, 0);

  it('practice asks 10; a test 20, or the slow kinds 10; a re-test or review 10', () => {
    expect(total(runPlan(lesson('home-1-3-5'), 'practice', [], all))).toBe(10);
    expect(total(runPlan(lesson('nk-keyboard'), 'test', [], all))).toBe(20);
    expect(total(runPlan(lesson('mel-first-phrases'), 'test', [], all))).toBe(10);
    expect(total(runPlan(lesson('home-1-3-5'), 'retest', [], all))).toBe(10);
    expect(total(runPlan(lesson('home-1-3-5'), 'review', [], all))).toBe(10);
  });

  it('a test leaves the hum template out', () => {
    const hum = all.templates.filter((t) => t.kind === 'hum').map((t) => t.id);
    expect(lesson('home-6-and-7').exercises.some((id) => hum.includes(id))).toBe(true);
    expect(runPlan(lesson('home-6-and-7'), 'test', [], all).some((i) => hum.includes(i.templateId))).toBe(false);
  });

  it('checks use every timbre: no piano-only staging', () =>
    expect(runPlan(lesson('home-1-3-5'), 'test', [], all).every((i) => !i.pianoOnly?.length)).toBe(true));

  it('practice staging counts only the lesson\'s own practice answers', () => {
    const tag = (as: AttemptRecord[], lessonId: string, runKind: string) => as.map((a) => ({ ...a, params: { run: 'r', runKind, lesson: lessonId, runSize: 10 } }));
    const mastered = L2;
    const staged = (as: AttemptRecord[]) => runPlan(lesson('home-1-3-5'), 'practice', as, all)[0]!.pianoOnly;
    expect(staged(tag(mastered, 'home-2-and-4', 'practice'))).toHaveLength(3);
    expect(staged(tag(mastered, 'home-1-3-5', 'test'))).toHaveLength(3);
    expect(staged(mastered)).toHaveLength(3);
    expect(staged(tag(mastered, 'home-1-3-5', 'practice'))).toEqual([]);
  });
});
