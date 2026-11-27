import type { AttemptRecord } from '@tonic/shared';
import { describe, expect, it } from 'vitest';
import { bucket, calendarWeeks, weeklyAccuracy } from '../src/progress/history';

const at = (iso: string, correct: boolean | null = true) => ({ clientTs: iso, correct }) as AttemptRecord;
// 2020-11-04 is a Wednesday; its day number:
const wed = Date.UTC(2020, 10, 4) / 86_400_000;

describe('history', () => {
  it('lays out 12 Monday-first weeks, counting per local day and flagging the future', () => {
    const w = calendarWeeks([at('2020-11-04T10:00:00Z'), at('2020-11-04T11:00:00Z')], wed, 0);
    expect(w).toHaveLength(12);
    expect(w[11]![2]).toEqual({ day: wed, count: 2, future: false });
    expect(w[11]![3]!.future).toBe(true);
    expect(w[0]![0]!.day).toBe(wed - 2 - 77);
  });
  it('uses the local day', () => {
    // 23:30 UTC with tz offset -60 (UTC+1) is already the next local day
    expect(calendarWeeks([at('2020-11-04T23:30:00Z')], wed + 1, -60)[11]![3]!.count).toBe(1);
  });
  it('buckets counts', () => expect([0, 1, 9, 10, 19, 20].map(bucket)).toEqual([0, 1, 1, 2, 2, 3]));
  it('computes weekly accuracy over the last 8 weeks with attempts', () => {
    const ten = (day: string) => Array.from({ length: 10 }, (_, i) => at(`${day}T10:00:00Z`, i < 8));
    expect(weeklyAccuracy(ten('2020-11-04'), 0)).toEqual([{ monday: wed - 2, pct: 80 }]);
    const many = Array.from({ length: 10 }, (_, i) => at(`2020-0${i < 9 ? i + 1 : 1}-0${i < 9 ? 6 : 7}T10:00:00Z`));
    expect(weeklyAccuracy(many, 0).length).toBeLessThanOrEqual(8);
  });
});
