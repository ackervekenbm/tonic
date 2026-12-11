// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import type { AttemptRecord } from '@tonic/shared';
import { byTimeThenId, counts, localDay, masteryOf, weightedAccuracy, type MasteryClass } from './mastery';

export const INTERVALS_DAYS = [1, 3, 7, 14, 30, 60];

export interface Review {
  level: number;
  dueDay: number | null;
}

const dayOf = (a: AttemptRecord, tzOffsetMin: number) => localDay(Date.parse(a.clientTs), tzOffsetMin);

/** Spaced-review state of a skill; days are local day numbers (tzOffsetMin = Date#getTimezoneOffset). */
/** `cls`: the skill's mastery class, so a piano-only skill's pass starts its reviews too. */
export function reviewOf(attempts: readonly AttemptRecord[], skillId: string, tzOffsetMin: number, cls: MasteryClass = 'ear'): Review {
  const mine = attempts.filter((a) => counts(a, skillId)).sort(byTimeThenId);
  const review: Review = { level: 0, dueDay: null };
  for (let i = 0; i < mine.length; ) {
    const day = dayOf(mine[i]!, tzOffsetMin);
    let end = i;
    while (end < mine.length && dayOf(mine[end]!, tzOffsetMin) === day) end++;
    const today = mine.slice(i, end);
    if (review.dueDay === null) {
      // 40 answers always fill masteryOf's window: every answer weighs at least 0.5.
      // Reviews start the day after a pass, so they bring the learner back on the days mastery needs.
      if (masteryOf(mine.slice(Math.max(0, end - 40), end), skillId, cls).passed) review.dueDay = day + 1;
    } else {
      const acc = weightedAccuracy(today);
      // Before dueDay only a miss (>=3 attempts, <80%) counts, so daily practice elsewhere can't postpone or advance review.
      // On a review day any attempts count (a 10-question review spreads thin over skills); a few misses (<3) change nothing.
      if (day < review.dueDay) {
        if (today.length >= 3 && acc < 0.8) {
          review.level = 0;
          review.dueDay = day + INTERVALS_DAYS[0]!;
        }
      } else if (acc >= 0.8) {
        if (acc >= 0.9) review.level = Math.min(review.level + 1, 5);
        review.dueDay = day + INTERVALS_DAYS[review.level]!;
      } else if (today.length >= 3) {
        review.level = 0;
        review.dueDay = day + INTERVALS_DAYS[0]!;
      }
    }
    i = end;
  }
  return review;
}

export const isDue = (r: Review, today: number): boolean => r.dueDay !== null && today >= r.dueDay;
