// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

const KEY = 'tonic.tapOffsetMs';
// In memory too, so a device whose storage throws is calibrated once per page load, not per question.
let memory: number | null = null;

/** This device's tap latency in ms (taps land this long after the sound), or null before calibration. */
export function getTapOffset(): number | null {
  if (memory !== null) return memory;
  try {
    const v = localStorage.getItem(KEY);
    const n = v === null ? NaN : Number(v);
    return Number.isFinite(n) ? n : null;
  } catch {
    return null;
  }
}

export function setTapOffset(ms: number): void {
  memory = ms;
  try {
    localStorage.setItem(KEY, String(ms));
  } catch {
    // Not persisted.
  }
}

/** Test helper: forget the offset everywhere. */
export function clearTapOffset(): void {
  memory = null;
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing stored.
  }
}
