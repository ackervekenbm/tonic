// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

const key = (userId: string) => `tonic.goal.${userId}`;

/** Days per week the learner aims for (1-7); 5 until chosen. Storage can throw, so fall back to the default. */
export function getWeeklyGoal(userId: string): number {
  try {
    const n = Number(localStorage.getItem(key(userId)));
    return Number.isInteger(n) && n >= 1 && n <= 7 ? n : 5;
  } catch {
    return 5;
  }
}

export const hasWeeklyGoal = (userId: string): boolean => {
  try {
    return localStorage.getItem(key(userId)) !== null;
  } catch {
    return true; // can't save a choice, so don't ask
  }
};

export function setWeeklyGoal(userId: string, n: number): void {
  try {
    localStorage.setItem(key(userId), String(n));
  } catch {
    // Not saved: the default applies.
  }
}
