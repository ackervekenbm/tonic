// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { useSyncExternalStore } from 'react';

const KEY = 'tonic.audioChecked';
// In memory too, so a device whose storage throws (private mode) is asked once per page load, not per visit.
let memory = false;
const listeners = new Set<() => void>();

// Per device. Storage can throw; then only the in-memory value counts.
export function isAudioChecked(): boolean {
  if (memory) return true;
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export function setAudioChecked(): void {
  memory = true;
  try {
    localStorage.setItem(KEY, '1');
  } catch {
    // Not persisted.
  }
  listeners.forEach((fn) => fn());
}

/** Test helper: forget the flag everywhere. */
export function clearAudioChecked(): void {
  memory = false;
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing stored.
  }
  listeners.forEach((fn) => fn());
}

export const useAudioChecked = (): boolean =>
  useSyncExternalStore(
    (fn) => (listeners.add(fn), () => void listeners.delete(fn)),
    isAudioChecked,
  );
