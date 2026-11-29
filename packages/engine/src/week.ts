// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import type { AttemptRecord } from '@tonic/shared';
import { localDay } from './review';

/** Local day numbers (tzOffsetMin = Date#getTimezoneOffset) with at least one attempt. */
export const practiceDays = (attempts: readonly AttemptRecord[], tzOffsetMin: number): Set<number> =>
  new Set(attempts.map((a) => localDay(Date.parse(a.clientTs), tzOffsetMin)));

/** The Monday-first week containing `today`; day 0 (1970-01-01) was a Thursday. */
export const weekDays = (today: number): number[] => {
  const monday = today - ((today + 3) % 7);
  return Array.from({ length: 7 }, (_, i) => monday + i);
};
