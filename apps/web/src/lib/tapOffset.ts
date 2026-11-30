// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { useSyncExternalStore } from 'react';

const KEY = 'tonic.tapOffsetMs';
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());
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
  changed();
}

/** The offset, re-rendering when it is calibrated (so the player's coach line moves on from calibration). */
export const useTapOffset = () => useSyncExternalStore(subscribe, getTapOffset);
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

/** Test helper: forget the offset everywhere. */
export function clearTapOffset(): void {
  memory = null;
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing stored.
  }
  changed();
}
