// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import type { AttemptRecord } from '@tonic/shared';

export interface Mastery {
  /** Answers in the window (up to 20). */
  trials: number;
  accuracy: number;
  keys: number;
  timbres: number;
  /** The window rule (20 answers, 90%, keys and timbres) holds now: the lesson moves on and reviews start. */
  passed: boolean;
  /** Local days with an answer for the skill, all of its answers, not only the window. */
  days: number;
  /** Passed, with answers on MASTERY_DAYS days. */
  mastered: boolean;
}

const SELF_SCORE = { nailed: 1, close: 0.5, missed: 0 } as const;
/** Ear skills need answers in this many keys among the last 20. */
export const MASTERY_KEYS = 4;
const WINDOW = 20;
/** Mastery is shown over time: a skill needs answers on this many different days, not one long sitting. */
export const MASTERY_DAYS = 3;
/** `ear`: keys and 2 instruments count; `piano`: an ear skill heard on piano only (the keyboard course), keys count; `theory`: neither. */
export type MasteryClass = 'ear' | 'piano' | 'theory';
const DEGREE_SKILL = /^degree\.[1-7]\.major$/;

/** Home or fifth's own ability: a degree-id template between two degrees (`params.skill`). */
export const HOME_OR_FIFTH = 'home.1-vs-5';

// Before it had its own ability, home or fifth logged its answers as degree.1/degree.5.major (two `degrees`, no
// `skill`): they are home or fifth's, never the degree skills', which are asked among more choices.
const skillsOf = (a: AttemptRecord) =>
  a.skillIds.some((s) => DEGREE_SKILL.test(s)) && Array.isArray(a.params?.degrees) && a.params.degrees.length === 2 && !a.params.skill ? [HOME_OR_FIFTH] : a.skillIds;

// A wrong degree-id answer "d" is also a miss for degree d, so pressing one degree every time can't master it.
// Derived from the record (skill shape + answer), so no stored field changes. Other kinds log the same rule as
// `params.skillOf` (answer → skill).
export const counts = (a: AttemptRecord, skillId: string) => {
  const skills = skillsOf(a);
  return (
    skills.includes(skillId) ||
    (a.correct === false &&
      ((skills.some((s) => DEGREE_SKILL.test(s)) && `degree.${a.answer}.major` === skillId) ||
        (a.params?.skillOf as Record<string, unknown> | undefined)?.[a.answer] === skillId))
  );
};

// shortcut: past attempts use today's UTC offset, so a daylight-saving change can move a late-evening attempt to the next day; store the offset per attempt if that matters
/** Local day number of a timestamp (tzOffsetMin = Date#getTimezoneOffset). */
export const localDay = (ms: number, tzOffsetMin: number) => Math.floor((ms - tzOffsetMin * 60_000) / 86_400_000);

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

/**
 * Passed: the last 20 answers, 9 in 10 right, and for ear skills in MASTERY_KEYS keys and 2
 * timbres (`piano` skills: the keys only). Mastered: passed, with the skill answered on MASTERY_DAYS local days (tzOffsetMin = Date#getTimezoneOffset).
 */
export function masteryOf(
  attempts: readonly AttemptRecord[],
  skillId: string,
  cls: MasteryClass = 'ear',
  tzOffsetMin = new Date().getTimezoneOffset(),
): Mastery {
  const mine = attempts.filter((a) => counts(a, skillId)).sort(byTimeThenId);
  const passed = passes(mine, cls);
  const days = new Set(mine.map((a) => localDay(Date.parse(a.clientTs), tzOffsetMin))).size;
  return { ...passed, days, mastered: passed.passed && days >= MASTERY_DAYS };
}

/** The window rule on a skill's answers (sorted, already filtered by `counts`). */
function passes(mine: readonly AttemptRecord[], cls: MasteryClass) {
  const last = mine.slice(-WINDOW);
  const accuracy = weightedAccuracy(last);
  const keys = new Set(last.map((a) => a.key)).size;
  const timbres = new Set(last.map((a) => a.timbre)).size;
  return {
    trials: last.length,
    accuracy,
    keys,
    timbres,
    passed: last.length >= WINDOW && accuracy >= 0.9 && (cls === 'theory' || (keys >= MASTERY_KEYS && (cls === 'piano' || timbres >= 2))),
  };
}
