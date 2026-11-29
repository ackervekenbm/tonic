// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import type { AttemptRecord } from '@tonic/shared';
import { describe, expect, it } from 'vitest';
import { localDay, practiceDays, weekDays } from '../src';

describe('weekDays', () => {
  it('starts on Monday: a Sunday gets the Monday six days earlier first', () => {
    const sunday = localDay(Date.parse('2026-11-29T12:00:00Z'), 0);
    const w = weekDays(sunday);
    expect(w).toHaveLength(7);
    expect(w[0]).toBe(sunday - 6);
    expect(w[6]).toBe(sunday);
    expect(weekDays(sunday - 6)).toEqual(w); // the Monday itself
    expect(weekDays(sunday + 1)[0]).toBe(sunday + 1); // next Monday
  });
});

describe('practiceDays', () => {
  it('collects local days, honouring the offset', () => {
    const at = (iso: string) => ({ clientTs: iso }) as AttemptRecord;
    const as = [at('2026-11-27T23:30:00Z'), at('2026-11-27T10:00:00Z'), at('2026-11-28T00:30:00Z')];
    expect(practiceDays(as, 0).size).toBe(2);
    expect(practiceDays(as, -60).size).toBe(2); // UTC+1: 23:30Z is already the 28th
  });
});
