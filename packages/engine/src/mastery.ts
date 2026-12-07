// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import type { AttemptRecord } from '@tonic/shared';

export interface Mastery {
  /** Answers in the window, a two-degree degree-id pick counting half (answerWeight; whole numbers, rounded down). */
  trials: number;
  accuracy: number;
  keys: number;
  timbres: number;
  /** The window rule (20 answers, 90%, keys and timbres) holds now: the lesson moves on and reviews start. */
  passed: boolean;
  /** Local days with an answer for the skill, all of its answers, not only the window. */
  days: number;
  /** Passed, with answers on MASTERY_DAYS days (or passed on answers before MULTI_DAY_FROM, the old rule). */
  mastered: boolean;
}

const SELF_SCORE = { nailed: 1, close: 0.5, missed: 0 } as const;
/** Ear skills need answers in this many keys among the last 20. */
export const MASTERY_KEYS = 4;
const WINDOW = 20;
/** Mastery is shown over time: a skill needs answers on this many different days, not one long sitting. */
export const MASTERY_DAYS = 3;
/** Passed on answers logged before this, a skill stays mastered under the old one-sitting rule. */
export const MULTI_DAY_FROM = Date.parse('2026-12-08T00:00:00Z');
const DEGREE_SKILL = /^degree\.[1-7]\.major$/;

// A wrong degree-id answer "d" is also a miss for degree d, so pressing one degree every time can't master it.
// Derived from the record (skill shape + answer), so no stored field changes. Other kinds log the same rule as
// `params.skillOf` (answer → skill).
export const counts = (a: AttemptRecord, skillId: string) =>
  a.skillIds.includes(skillId) ||
  (a.correct === false &&
    ((a.skillIds.some((s) => DEGREE_SKILL.test(s)) && `degree.${a.answer}.major` === skillId) ||
      (a.params?.skillOf as Record<string, unknown> | undefined)?.[a.answer] === skillId));

// shortcut: past attempts use today's UTC offset, so a daylight-saving change can move a late-evening attempt to the next day; store the offset per attempt if that matters
/** Local day number of a timestamp (tzOffsetMin = Date#getTimezoneOffset). */
export const localDay = (ms: number, tzOffsetMin: number) => Math.floor((ms - tzOffsetMin * 60_000) / 86_400_000);

export const byTimeThenId = (a: AttemptRecord, b: AttemptRecord) =>
  Date.parse(a.clientTs) - Date.parse(b.clientTs) || (a.id < b.id ? -1 : 1);

/** Answers logged before this keep full weight, so progress made under the old rule stands. */
export const HALF_WEIGHT_FROM = Date.parse('2026-12-07T00:00:00Z');
// A degree-id pick between two degrees (home-1-vs-5) is right half the time by guessing, so it counts as half an
// answer, in the window and in accuracy: a skill later asked among seven isn't mastered on two-choice answers alone.
// Read from the stored record (a graded degree or bass skill, two `degrees` in params), so old records need no change;
// hum (self-graded) and dictation (melody skills) never match.
export const answerWeight = (a: AttemptRecord) =>
  a.correct !== null && a.skillIds.some((s) => /^(degree|bass)\./.test(s)) && Array.isArray(a.params?.degrees) && a.params.degrees.length === 2 &&
  Date.parse(a.clientTs) >= HALF_WEIGHT_FROM ? 0.5 : 1;

/** Weighted accuracy: self-grades weigh 0.5 and score by SELF_SCORE; two-degree degree-id picks weigh half (answerWeight). */
export function weightedAccuracy(list: readonly AttemptRecord[]): number {
  let num = 0;
  let den = 0;
  for (const a of list) {
    const w = (a.correct === null ? 0.5 : 1) * answerWeight(a);
    num += w * (a.correct === null ? SELF_SCORE[a.selfGrade!] : a.correct ? 1 : 0);
    den += w;
  }
  return den ? num / den : 0;
}

/**
 * Passed: the last answers worth 20 (answerWeight), 9 in 10 right, and for ear skills in MASTERY_KEYS keys and 2
 * timbres. Mastered: passed, with the skill answered on MASTERY_DAYS local days (tzOffsetMin = Date#getTimezoneOffset).
 */
export function masteryOf(
  attempts: readonly AttemptRecord[],
  skillId: string,
  cls: 'ear' | 'theory' = 'ear',
  tzOffsetMin = new Date().getTimezoneOffset(),
): Mastery {
  const mine = attempts.filter((a) => counts(a, skillId)).sort(byTimeThenId);
  const passed = passes(mine, cls);
  const days = new Set(mine.map((a) => localDay(Date.parse(a.clientTs), tzOffsetMin))).size;
  const old = mine.filter((a) => Date.parse(a.clientTs) < MULTI_DAY_FROM);
  const grandfathered = old.length > 0 && passes(old, cls).passed;
  return { ...passed, days, mastered: passed.passed && (days >= MASTERY_DAYS || grandfathered) };
}

/** The window rule on a skill's answers (sorted, already filtered by `counts`). */
function passes(mine: readonly AttemptRecord[], cls: 'ear' | 'theory') {
  const last: AttemptRecord[] = [];
  let weight = 0;
  for (let i = mine.length - 1; i >= 0 && weight < WINDOW; i--) {
    last.unshift(mine[i]!);
    weight += answerWeight(mine[i]!);
  }
  const accuracy = weightedAccuracy(last);
  const keys = new Set(last.map((a) => a.key)).size;
  const timbres = new Set(last.map((a) => a.timbre)).size;
  return {
    trials: Math.floor(weight),
    accuracy,
    keys,
    timbres,
    passed: weight >= WINDOW && accuracy >= 0.9 && (cls === 'theory' || (keys >= MASTERY_KEYS && timbres >= 2)),
  };
}
