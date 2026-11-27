import type { AttemptRecord } from '@tonic/shared';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { INTERVALS_DAYS, isDue, reviewOf } from '../src';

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
  it('80-90% day leaves level unchanged', () =>
    expect(reviewOf([...mastered, ...onDay(D + 1, 10, 2)], 's', 0).level).toBe(0));
  it('practising before due does not advance level', () =>
    expect(reviewOf([...mastered, ...onDay(D + 1, 10), ...onDay(D + 2, 10)], 's', 0).level).toBe(1));
  it('days with <3 attempts are ignored', () =>
    expect(reviewOf([...mastered, ...onDay(D + 1, 2)], 's', 0)).toEqual({ level: 0, dueDay: D + 1 }));
  it('level caps at 5', () => {
    let day = D + 1;
    const all = [...mastered];
    for (let i = 0; i < 8; i++, day += 60) all.push(...onDay(day, 5));
    expect(reviewOf(all, 's', 0)).toEqual({ level: 5, dueDay: day - 60 + INTERVALS_DAYS[5]! });
  });
  it('23:30 local at UTC+1 (offset -60) is that local day, not the next UTC day', () => {
    // 22:30Z on D-1 is 23:30 local on D-1; build mastery ending then
    const late = Array.from({ length: 20 }, (_, i) => mk((D - 1) * DAY + 22.5 * 3_600_000 + i * 1000));
    expect(reviewOf(late, 's', -60).dueDay).toBe(D);
    expect(reviewOf(late, 's', 0).dueDay).toBe(D); // UTC day is D-1 too; contrast below
    const later = late.map((a) => ({ ...a, clientTs: new Date(Date.parse(a.clientTs) + 3_600_000).toISOString() }));
    expect(reviewOf(later, 's', -60).dueDay).toBe(D + 1); // 00:30 local next day
    expect(reviewOf(later, 's', 0).dueDay).toBe(D);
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
