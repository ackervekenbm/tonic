// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import type { AttemptRecord } from '@tonic/shared';

export interface Mastery {
  trials: number;
  accuracy: number;
  keys: number;
  timbres: number;
  mastered: boolean;
}

const SELF_SCORE = { nailed: 1, close: 0.5, missed: 0 } as const;
const DEGREE_SKILL = /^degree\.[1-7]\.major$/;

// A wrong degree-id answer "d" is also a miss for degree d, so pressing one degree every time can't master it.
// Derived from the record (skill shape + answer), so no stored field changes. Other kinds log the same rule as
// `params.skillOf` (answer → skill).
export const counts = (a: AttemptRecord, skillId: string) =>
  a.skillIds.includes(skillId) ||
  (a.correct === false &&
    ((a.skillIds.some((s) => DEGREE_SKILL.test(s)) && `degree.${a.answer}.major` === skillId) ||
      (a.params?.skillOf as Record<string, unknown> | undefined)?.[a.answer] === skillId));

export const byTimeThenId = (a: AttemptRecord, b: AttemptRecord) =>
  Date.parse(a.clientTs) - Date.parse(b.clientTs) || (a.id < b.id ? -1 : 1);

/** Weighted accuracy: self-grades weigh 0.5 and score by SELF_SCORE. */
export function weightedAccuracy(list: readonly AttemptRecord[]): number {
  let num = 0;
  let den = 0;
  for (const a of list) {
    const w = a.correct === null ? 0.5 : 1;
    num += w * (a.correct === null ? SELF_SCORE[a.selfGrade!] : a.correct ? 1 : 0);
    den += w;
  }
  return den ? num / den : 0;
}

export function masteryOf(attempts: readonly AttemptRecord[], skillId: string, cls: 'ear' | 'theory' = 'ear'): Mastery {
  const last = attempts
    .filter((a) => counts(a, skillId))
    .sort(byTimeThenId)
    .slice(-20);
  const accuracy = weightedAccuracy(last);
  const keys = new Set(last.map((a) => a.key)).size;
  const timbres = new Set(last.map((a) => a.timbre)).size;
  return {
    trials: last.length,
    accuracy,
    keys,
    timbres,
    mastered: last.length === 20 && accuracy >= 0.9 && (cls === 'theory' || (keys >= 2 && timbres >= 2)),
  };
}
