// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { localDay, weekDays } from '@tonic/engine';
import type { AttemptRecord } from '@tonic/shared';

export interface Cell {
  day: number;
  count: number;
  future: boolean;
}

/** `weeks` Monday-first weeks ending with the one containing `today`; days after today are flagged `future`. */
export function calendarWeeks(attempts: readonly AttemptRecord[], today: number, tzOffsetMin: number, weeks = 12): Cell[][] {
  const counts = new Map<number, number>();
  for (const a of attempts) {
    const d = localDay(Date.parse(a.clientTs), tzOffsetMin);
    counts.set(d, (counts.get(d) ?? 0) + 1);
  }
  const monday = weekDays(today)[0]!;
  return Array.from({ length: weeks }, (_, w) =>
    Array.from({ length: 7 }, (_, i) => {
      const day = monday - 7 * (weeks - 1 - w) + i;
      return { day, count: counts.get(day) ?? 0, future: day > today };
    }),
  );
}

/** Shade bucket of a day's answer count: 0, 1-9, 10-19, 20+. */
export const bucket = (n: number) => (n === 0 ? 0 : n < 10 ? 1 : n < 20 ? 2 : 3);

/** Correct share (graded attempts only, unweighted; self-graded ones are ignored) for the last `n` weeks that have attempts, oldest first. */
export function weeklyAccuracy(attempts: readonly AttemptRecord[], tzOffsetMin: number, n = 8): { monday: number; pct: number }[] {
  const by = new Map<number, { right: number; all: number }>();
  for (const a of attempts) {
    if (a.correct === null) continue;
    const monday = weekDays(localDay(Date.parse(a.clientTs), tzOffsetMin))[0]!;
    const w = by.get(monday) ?? { right: 0, all: 0 };
    w.all++;
    if (a.correct === true) w.right++;
    by.set(monday, w);
  }
  return [...by]
    .sort(([a], [b]) => a - b)
    .slice(-n)
    .map(([monday, w]) => ({ monday, pct: Math.round((w.right / w.all) * 100) }));
}
