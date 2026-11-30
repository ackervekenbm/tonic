// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { describe, expect, it } from 'vitest';
import { beatGrid, calibrateOffset, scoreTaps } from '../src/rhythm';

describe('beatGrid', () => {
  it('gives 8 beats at 0.5 s for 2 bars at 120 bpm', () => {
    expect(beatGrid(120, 2)).toEqual([0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5]);
    expect(beatGrid(60, 1, 3, 2)).toEqual([2, 3, 4]);
  });
});

describe('scoreTaps', () => {
  const targets = beatGrid(120, 2);
  const late = targets.map((t) => t + 0.3);
  it('taps 300 ms late miss with offset 0 and all hit with offset 300', () => {
    expect(scoreTaps(late, targets, 0)).toMatchObject({ hits: 0, misses: 8, extra: 8 });
    const s = scoreTaps(late, targets, 300);
    expect(s).toMatchObject({ hits: 8, misses: 0, extra: 0 });
    expect(Math.abs(s.medianErrorMs!)).toBeLessThan(1e-6);
  });
  it('zero taps miss everything with no median', () => {
    expect(scoreTaps([], targets, 0)).toEqual({ hits: 0, misses: 8, extra: 0, medianErrorMs: null, errorsMs: [] });
  });
  it('a tap matches one target only, and a doubled tap is extra', () => {
    expect(scoreTaps([0.01, 0.02], [0, 0.05], 0, 20)).toMatchObject({ hits: 1, misses: 1, extra: 1 });
    expect(scoreTaps([0.01, 0.02, 0.5], [0, 0.5], 0)).toMatchObject({ hits: 2, extra: 1, medianErrorMs: 5 });
  });
});

describe('calibrateOffset', () => {
  const clicks = beatGrid(90, 3);
  it('taps 180 ms late give 180', () => {
    expect(calibrateOffset(clicks.map((t) => t + 0.18), clicks)).toBe(180);
  });
  it('a late device (+350 ms) is not matched to the next click; early taps (-40 ms) count', () => {
    expect(calibrateOffset(clicks.map((t) => t + 0.35), clicks)).toBe(350);
    expect(calibrateOffset(clicks.map((t) => t - 0.04), clicks)).toBe(-40);
  });
  it('matches only within [-50, +400] ms and ignores the first four clicks', () => {
    expect(calibrateOffset(clicks.map((t) => t - 0.1), clicks)).toBeNull();
    expect(calibrateOffset(clicks.map((t) => t + 0.45), clicks)).toBeNull();
    expect(calibrateOffset(clicks.slice(4).map((t) => t + 0.02), clicks)).toBe(20);
  });
  it('a double tap in one click\'s span: the tap nearest the click counts', () => {
    const doubled = clicks.flatMap((t) => [t + 0.03, t + 0.2]);
    expect(calibrateOffset(doubled, clicks)).toBe(30);
  });
  it('fewer than 6 matched taps asks again', () => {
    expect(calibrateOffset(clicks.slice(4, 9).map((t) => t + 0.18), clicks)).toBeNull();
    expect(calibrateOffset([], clicks)).toBeNull();
  });
});
