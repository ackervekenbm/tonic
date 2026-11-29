// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import type { AttemptRecord } from '@tonic/shared';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { INTERVALS_DAYS, isDue, masteryOf, reviewOf } from '../src';

const DAY = 86_400_000;
const D = 20_000; // a local day number (offset 0 = UTC)
let n = 0;
const mk = (ts: number, o: Partial<AttemptRecord> = {}): AttemptRecord => ({
  id: `018f0000-0000-7000-8000-${String(n++).padStart(12, '0')}`,
  skillIds: ['s'],
  templateId: 't',
  contentVersion: 'abcdefabcdef',
  generatorVersion: 1,
  seed: 1,
  params: {},
  key: n % 2 ? 'C:major' : 'D:major',
  timbre: n % 2 ? 'piano' : 'synth',
  answer: '1',
  correct: true,
  selfGrade: null,
  latencyMs: 1,
  clientTs: new Date(ts).toISOString(),
  ...o,
});
// `count` attempts on day `day`, the first `wrong` of them wrong
const onDay = (day: number, count: number, wrong = 0) =>
  Array.from({ length: count }, (_, i) => mk(day * DAY + 3_600_000 + i * 1000, { correct: i >= wrong }));
const mastered = onDay(D, 20);

describe('reviewOf', () => {
  it('never mastered: no due day', () => expect(reviewOf(onDay(D, 19), 's', 0)).toEqual({ level: 0, dueDay: null }));
  it('mastered on D: due D+1', () => expect(reviewOf(mastered, 's', 0)).toEqual({ level: 0, dueDay: D + 1 }));
  it('>=90% review on D+1: level 1, due D+4', () =>
    expect(reviewOf([...mastered, ...onDay(D + 1, 10)], 's', 0)).toEqual({ level: 1, dueDay: D + 4 }));
  it('<80% day resets to level 0, due next day', () => {
    const r = reviewOf([...mastered, ...onDay(D + 1, 10), ...onDay(D + 4, 10, 5)], 's', 0);
    expect(r).toEqual({ level: 0, dueDay: D + 5 });
  });
  it('80-90% review day keeps level 1 and reschedules from that day', () =>
    expect(reviewOf([...mastered, ...onDay(D + 1, 10), ...onDay(D + 4, 10, 2)], 's', 0)).toEqual({
      level: 1,
      dueDay: D + 7,
    }));
  it('before due: 85% and 95% days change nothing; the due-day review then advances', () => {
    const l1 = [...mastered, ...onDay(D + 1, 10)];
    for (const wrong of [3, 1]) {
      expect(reviewOf([...l1, ...onDay(D + 2, 20, wrong)], 's', 0)).toEqual({ level: 1, dueDay: D + 4 });
    }
    expect(reviewOf([...l1, ...onDay(D + 2, 20, 1), ...onDay(D + 4, 10)], 's', 0)).toEqual({ level: 2, dueDay: D + 11 });
  });
  it('practising before due does not advance level', () =>
    expect(reviewOf([...mastered, ...onDay(D + 1, 10), ...onDay(D + 2, 10)], 's', 0).level).toBe(1));
  it('before due, days with <3 attempts are ignored', () =>
    expect(reviewOf([...mastered, ...onDay(D + 1, 10), ...onDay(D + 2, 2, 2)], 's', 0)).toEqual({ level: 1, dueDay: D + 4 }));
  it('due day with 2 right attempts advances', () =>
    expect(reviewOf([...mastered, ...onDay(D + 1, 2)], 's', 0)).toEqual({ level: 1, dueDay: D + 4 }));
  it('due day with 1 wrong attempt stays due, level kept', () =>
    expect(reviewOf([...mastered, ...onDay(D + 1, 10), ...onDay(D + 4, 1, 1)], 's', 0)).toEqual({ level: 1, dueDay: D + 4 }));
  it('due day with 2 wrong attempts changes nothing', () =>
    expect(reviewOf([...mastered, ...onDay(D + 1, 10), ...onDay(D + 4, 2, 2)], 's', 0)).toEqual({ level: 1, dueDay: D + 4 }));
  it('windowed mastery check equals the full-prefix one', () =>
    fc.assert(
      fc.property(fc.array(fc.boolean(), { minLength: 15, maxLength: 60 }), (oks) => {
        const log = oks.map((ok, i) => mk(D * DAY + i * 60_000, { correct: ok }));
        for (let end = 1; end <= log.length; end++) {
          expect(masteryOf(log.slice(Math.max(0, end - 20), end), 's')).toEqual(masteryOf(log.slice(0, end), 's'));
        }
      }),
    ));
  it('level caps at 5', () => {
    let day = D + 1;
    const all = [...mastered];
    for (let i = 0; i < 8; i++, day += 60) all.push(...onDay(day, 5));
    expect(reviewOf(all, 's', 0)).toEqual({ level: 5, dueDay: day - 60 + INTERVALS_DAYS[5]! });
  });
  it('local day follows the offset: 23:30 local at UTC+1 and UTC-5 stay on their local day', () => {
    const at = (ms: number) => Array.from({ length: 20 }, (_, i) => mk(ms + i * 1000));
    // 22:30Z on D = 23:30 local on D at UTC+1 (offset -60); 00:30 local on D+1 would be the next day
    expect(reviewOf(at(D * DAY + 22.5 * 3_600_000), 's', -60).dueDay).toBe(D + 1);
    expect(reviewOf(at(D * DAY + 23.5 * 3_600_000), 's', -60).dueDay).toBe(D + 2);
    // 04:30Z on UTC day D+1 = 23:30 local on D at UTC-5 (offset 300)
    expect(reviewOf(at((D + 1) * DAY + 4.5 * 3_600_000), 's', 300).dueDay).toBe(D + 1);
    expect(reviewOf(at((D + 1) * DAY + 4.5 * 3_600_000), 's', 0).dueDay).toBe(D + 2);
  });
  it('isDue', () => {
    expect(isDue({ level: 0, dueDay: null }, 99)).toBe(false);
    expect(isDue({ level: 0, dueDay: 5 }, 4)).toBe(false);
    expect(isDue({ level: 0, dueDay: 5 }, 5)).toBe(true);
  });
  it('property: dueDay is always after the last practice day', () =>
    fc.assert(
      fc.property(
        fc.array(fc.record({ gap: fc.integer({ min: 1, max: 40 }), count: fc.integer({ min: 1, max: 12 }), wrong: fc.integer({ min: 0, max: 12 }) }), { maxLength: 8 }),
        (days) => {
          let day = D + 1;
          const all = [...mastered];
          let lastScored = D;
          for (const d of days) {
            day += d.gap;
            all.push(...onDay(day, d.count, Math.min(d.wrong, d.count)));
            if (d.count >= 3) lastScored = day;
          }
          const r = reviewOf(all, 's', 0);
          expect(r.dueDay).not.toBeNull();
          expect(r.dueDay!).toBeGreaterThan(lastScored);
        },
      ),
    ));
});
