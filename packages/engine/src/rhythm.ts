// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

/** Beat times in seconds: `bars * beatsPerBar` beats from `start`. */
export function beatGrid(bpm: number, bars: number, beatsPerBar = 4, start = 0): number[] {
  return Array.from({ length: bars * beatsPerBar }, (_, i) => start + (i * 60) / bpm);
}

export function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

/**
 * Each target takes its nearest unmatched tap within `windowMs`, after the tap is moved back by `offsetMs`.
 * `medianErrorMs` is the median signed error (tap late is positive) of the hits, `errorsMs` each hit's.
 */
export function scoreTaps(
  tapsSec: number[],
  targetsSec: number[],
  offsetMs: number,
  windowMs = 120,
): { hits: number; misses: number; extra: number; medianErrorMs: number | null; errorsMs: number[] } {
  const taps = tapsSec.map((t) => t - offsetMs / 1000);
  const used = new Set<number>();
  const errors: number[] = [];
  for (const target of targetsSec) {
    let best = -1;
    for (let i = 0; i < taps.length; i++) {
      const d = Math.abs(taps[i]! - target);
      if (!used.has(i) && d * 1000 <= windowMs && (best < 0 || d < Math.abs(taps[best]! - target))) best = i;
    }
    if (best < 0) continue;
    used.add(best);
    errors.push((taps[best]! - target) * 1000);
  }
  return { hits: errors.length, misses: targetsSec.length - errors.length, extra: taps.length - errors.length, medianErrorMs: median(errors), errorsMs: errors };
}

// A calibration tap belongs to a click when it lands in [click - early, click + late]: narrower than a beat
// at 90 bpm (667 ms), so a late device is never matched to the next click.
export const CALIBRATION = { bpm: 90, clicks: 12, scoreFrom: 4, minHits: 6, early: 50, late: 400, clamp: [-50, 400] } as const;

/** The tap offset in whole ms from taps along the calibration clicks (scored from the 5th), or null to try again. */
export function calibrateOffset(tapsSec: number[], clicksSec: number[]): number | null {
  // Each click takes the unused tap nearest it inside [click - early, click + late], so of a double tap the one nearer the click counts.
  const used = new Set<number>();
  const errors: number[] = [];
  for (const click of clicksSec.slice(CALIBRATION.scoreFrom)) {
    let best = -1;
    tapsSec.forEach((tap, i) => {
      const ms = (tap - click) * 1000;
      if (used.has(i) || ms < -CALIBRATION.early || ms > CALIBRATION.late) return;
      if (best < 0 || Math.abs(ms) < Math.abs(tapsSec[best]! - click) * 1000) best = i;
    });
    if (best < 0) continue;
    used.add(best);
    errors.push((tapsSec[best]! - click) * 1000);
  }
  const m = median(errors);
  if (errors.length < CALIBRATION.minHits || m === null) return null;
  return Math.round(Math.min(CALIBRATION.clamp[1], Math.max(CALIBRATION.clamp[0], m)));
}
