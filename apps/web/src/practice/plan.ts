import type { Content } from '@tonic/content';
import { isDue, masteryOf, reviewOf } from '@tonic/engine';
import type { AttemptRecord } from '@tonic/shared';

export type PlanItem = { templateId: string; count: number };

export const SESSION_SIZE = 20;
export const REVIEW_SHARE = 10;

// `total` questions over `templates`, as evenly as possible (earlier templates take the remainder).
const split = (templates: string[], total: number): PlanItem[] =>
  templates
    .map((templateId, i) => ({ templateId, count: Math.floor(total / templates.length) + (i < total % templates.length ? 1 : 0) }))
    .filter((p) => p.count > 0);

/** Today's session: due reviews, then the next lesson's new material once it has been practised; or, with neither, a review of everything mastered. */
export function todayPlan(
  content: Content,
  attempts: AttemptRecord[],
  today: number,
  tzOffsetMin: number,
): { items: PlanItem[]; newLessonId: string | null } {
  const mastered = new Set(content.skills.map((s) => s.id).filter((id) => masteryOf(attempts, id).mastered));
  const practiced = new Set(attempts.map((a) => a.templateId));
  const done = (l: Content['lessons'][number]) => l.skills.every((s) => mastered.has(s));
  const reviewable = content.lessons.filter((l) => done(l) || l.exercises.some((t) => practiced.has(t)));

  const due = content.skills.map((s) => s.id).filter((id) => isDue(reviewOf(attempts, id, tzOffsetMin), today));
  const reviewTemplates = [
    ...new Set(due.flatMap((id) => [...reviewable].reverse().find((l) => l.skills.includes(id))?.exercises ?? [])),
  ];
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
    return { items: split([...new Set(content.lessons.filter(done).flatMap((l) => l.exercises))], SESSION_SIZE), newLessonId };
  return { items, newLessonId };
}
