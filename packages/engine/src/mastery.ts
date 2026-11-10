import type { AttemptRecord } from '@tonic/shared';

export interface Mastery {
  trials: number;
  accuracy: number;
  keys: number;
  timbres: number;
  mastered: boolean;
}

const SELF_SCORE = { nailed: 1, close: 0.5, missed: 0 } as const;

export function masteryOf(attempts: readonly AttemptRecord[], skillId: string): Mastery {
  const last = attempts
    .filter((a) => a.skillIds.includes(skillId))
    .sort((a, b) => (a.clientTs < b.clientTs ? -1 : a.clientTs > b.clientTs ? 1 : a.id < b.id ? -1 : 1))
    .slice(-20);
  let num = 0;
  let den = 0;
  for (const a of last) {
    const w = a.correct === null ? 0.5 : 1;
    num += w * (a.correct === null ? SELF_SCORE[a.selfGrade!] : a.correct ? 1 : 0);
    den += w;
  }
  const accuracy = den ? num / den : 0;
  const keys = new Set(last.map((a) => a.key)).size;
  const timbres = new Set(last.map((a) => a.timbre)).size;
  return {
    trials: last.length,
    accuracy,
    keys,
    timbres,
    mastered: last.length === 20 && accuracy >= 0.9 && keys >= 2 && timbres >= 2,
  };
}
