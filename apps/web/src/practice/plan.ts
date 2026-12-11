// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { loadContent, type Content, type ExerciseTemplate, type Lesson } from '@tonic/content';
import { degreeSkill, generate, isDue, KIND_REGISTRY, masteryOf, reviewOf, type DegreeIdParams, type Mastery, type Question, type Timbre } from '@tonic/engine';
import type { AttemptRecord } from '@tonic/shared';
import { CHECK_SIZE, PRACTICE_SIZE, testSize, testTemplates, type RunKind } from '../progress/lessonProgress';
import { isLessonDone, practicedTemplates } from '../progress/testOut';

const bundled = loadContent();

/** `pianoOnly`: skills still on piano this session (staging); their questions play on piano only. */
export type PlanItem = { templateId: string; count: number; pianoOnly?: string[] };

export const SESSION_SIZE = 20;
export const REVIEW_SHARE = 10;

// `total` questions over `templates`, as evenly as possible (earlier templates take the remainder).
export const split = (templates: string[], total: number): PlanItem[] =>
  templates
    .map((templateId, i) => ({ templateId, count: Math.floor(total / templates.length) + (i < total % templates.length ? 1 : 0) }))
    .filter((p) => p.count > 0);

/**
 * Today's session: due reviews, then the next lesson's new material once it has been practised; or, with neither, a review of everything mastered.
 * `seen`: lessons read; one without skills is done once seen. `testedOut`: courses whose lessons count as done.
 */
export function todayPlan(
  content: Content,
  attempts: AttemptRecord[],
  today: number,
  tzOffsetMin: number,
  seen: Set<string> = new Set(),
  testedOut: Set<string> = new Set(),
): { items: PlanItem[]; newLessonId: string | null } {
  const mastery = new Map(content.skills.map((s) => [s.id, masteryOf(attempts, s.id, s.mastery)]));
  const practiced = practicedTemplates(attempts);
  const done = (l: Content['lessons'][number]) => isLessonDone(l, mastery, seen, testedOut, practiced, content);
  // Reviews and the fallback only use lessons learnt for real: a tested-out lesson is skipped, not reviewed.
  const learnt = (l: Content['lessons'][number]) => isLessonDone(l, mastery, seen, new Set(), practiced, content);
  const reviewable = content.lessons.filter((l) => learnt(l) || (!done(l) && l.exercises.some((t) => practiced.has(t))));
  // Reviews are listening practice: a template asking only theory skills, or self-graded (hum), stays out of them.
  const theory = new Set(content.skills.filter((s) => s.mastery === 'theory').map((s) => s.id));
  const listening = (id: string) => {
    const t = content.templates.find((t) => t.id === id)!;
    return !KIND_REGISTRY[t.kind].selfGraded && KIND_REGISTRY[t.kind].skills(t.params).some((s) => !theory.has(s));
  };

  // A stepping stone (home or fifth: a degree-id template that is an ability of its own) isn't reviewed once each of
  // its degrees is mastered among more choices: the harder lessons' reviews cover it.
  const outgrown = new Set(
    content.templates.flatMap((t) => {
      if (t.kind !== 'degree-id') return [];
      const p = t.params as DegreeIdParams;
      return p.skill && p.degrees.every((d) => mastery.get(degreeSkill({ ...p, skill: undefined }, d))?.mastered) ? [p.skill] : [];
    }),
  );
  // Theory skills have no audio review session: they never fall due.
  const due = content.skills
    .filter((s) => s.mastery !== 'theory' && !outgrown.has(s.id) && isDue(reviewOf(attempts, s.id, tzOffsetMin, s.mastery), today))
    .map((s) => s.id);
  const reviewTemplates = [
    // The latest lesson with a listening template for the skill: a hum-only lesson (home-hum) is passed over.
    ...new Set(due.flatMap((id) => [...reviewable].reverse().find((l) => l.skills.includes(id) && l.exercises.some(listening))?.exercises ?? [])),
  ].filter(listening);
  const items = reviewTemplates.length ? split(reviewTemplates, REVIEW_SHARE) : [];

  // Same rule as nextLessonId: first lesson with an unmastered skill, else the last one.
  const next = content.lessons.find((l) => !done(l)) ?? content.lessons.at(-1)!;
  let newLessonId: string | null = null;
  if (!done(next)) {
    // Only a lesson already practised: a new one starts on its own page, with its warm-up.
    if (!next.exercises.some((t) => practiced.has(t))) newLessonId = next.id;
    else
      for (const add of split(next.exercises, SESSION_SIZE - items.reduce((n, i) => n + i.count, 0))) {
        const same = items.find((i) => i.templateId === add.templateId);
        if (same) same.count += add.count; // review and new material from one template: one item
        else items.push(add);
      }
  }

  // Everything learnt and nothing due: still a useful session.
  if (!items.length && !newLessonId)
    return { items: split([...new Set(content.lessons.filter(learnt).flatMap((l) => l.exercises))].filter(listening), SESSION_SIZE), newLessonId };
  return { items, newLessonId };
}

/**
 * One lesson run's questions. Practice: the lesson's exercises, staged by its own practice answers only. A test asks
 * the graded templates (`testSize`), a re-test or review `CHECK_SIZE` of them; checks play every timbre.
 */
export function runPlan(lesson: Lesson, kind: RunKind, attempts: AttemptRecord[], content: Content = bundled): PlanItem[] {
  if (kind === 'practice') {
    const own = attempts.filter((a) => a.params?.lesson === lesson.id && a.params?.runKind === 'practice');
    return stageTimbres(content, split(lesson.exercises, PRACTICE_SIZE), own);
  }
  return split(testTemplates(lesson, content), kind === 'test' ? testSize(lesson, content) : CHECK_SIZE);
}

/** New sounds join as a skill goes well: piano until 10 trials at 80% or better, then every timbre (before mastery, which needs two). */
export const stagedTimbres = (m: Mastery | undefined, all: Timbre[]): Timbre[] =>
  m && m.trials >= 10 && m.accuracy >= 0.8 ? all : ['piano'];

/** Each item's skills not yet ready for every timbre, from the attempts at session start. */
export function stageTimbres(content: Content, items: PlanItem[], attempts: AttemptRecord[]): PlanItem[] {
  return items.map((item) => {
    const { kind, params } = content.templates.find((t) => t.id === item.templateId)!;
    if (!('timbres' in params)) return item;
    const { timbres } = params;
    const skills = KIND_REGISTRY[kind].skills(params);
    return { ...item, pianoOnly: skills.filter((s) => stagedTimbres(masteryOf(attempts, s), timbres).length < timbres.length) };
  });
}

/**
 * Staging within a session: once this session's graded answers for a piano-only skill reach 10 at 8 in 10 (as
 * `stagedTimbres` asks of the whole log), its questions from `from` on are drawn again from their seeds with every
 * timbre, so a strong first session can meet mastery's two timbres. The same array when nothing changes.
 */
export function restage(
  questions: Question[],
  from: number,
  answered: readonly { skillIds: string[]; correct: boolean | null }[],
  plan: PlanItem[],
  templateFor: (templateId: string) => ExerciseTemplate,
): Question[] {
  // shortcut: counts this session's answers only, not the log's from before it; a skill near the bar at session start waits for 10 more
  const tally = new Map<string, { right: number; n: number }>();
  for (const a of answered) {
    if (a.correct === null) continue;
    const t = tally.get(a.skillIds[0]!) ?? { right: 0, n: 0 };
    tally.set(a.skillIds[0]!, { right: t.right + (a.correct ? 1 : 0), n: t.n + 1 });
  }
  const ready = (s: string) => {
    const t = tally.get(s);
    return !!t && t.n >= 10 && t.right / t.n >= 0.8;
  };
  let changed = false;
  const out = questions.map((q, i) => {
    const skill = q.skillIds[0]!;
    if (i < from || q.timbre !== 'piano' || !ready(skill) || !plan.find((p) => p.templateId === q.templateId)?.pianoOnly?.includes(skill)) return q;
    const all = generate(templateFor(q.templateId), q.seed);
    if (all.timbre === 'piano') return q;
    changed = true;
    return all;
  });
  return changed ? out : questions;
}

/** One question, staged by the asked skill: a skill still on piano is asked on piano. */
export function stagedQuestion(t: ExerciseTemplate, pianoOnly: string[] | undefined, seed: number): Question {
  const q = generate(t, seed);
  // Only kinds with timbres are staged.
  if (!('timbres' in t.params) || !pianoOnly?.includes(q.skillIds[0]!) || !t.params.timbres.includes('piano')) return q;
  // Same question otherwise: every generator picks its timbre with one rng draw. The question keeps the params used, so it replays from its seed.
  return generate({ ...t, params: { ...t.params, timbres: ['piano'] } }, seed);
}
