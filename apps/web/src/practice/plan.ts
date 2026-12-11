// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { loadContent, type Content, type ExerciseTemplate, type Lesson } from '@tonic/content';
import { generate, KIND_REGISTRY, masteryOf, type Mastery, type Question, type Timbre } from '@tonic/engine';
import type { AttemptRecord } from '@tonic/shared';
import { CHECK_SIZE, PRACTICE_SIZE, testSize, testTemplates, type RunKind } from '../progress/lessonProgress';

const bundled = loadContent();

/** `pianoOnly`: skills still on piano this session (staging); their questions play on piano only. */
export type PlanItem = { templateId: string; count: number; pianoOnly?: string[] };

// `total` questions over `templates`, as evenly as possible (earlier templates take the remainder).
export const split = (templates: string[], total: number): PlanItem[] =>
  templates
    .map((templateId, i) => ({ templateId, count: Math.floor(total / templates.length) + (i < total % templates.length ? 1 : 0) }))
    .filter((p) => p.count > 0);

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
