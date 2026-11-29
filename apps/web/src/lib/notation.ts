// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

export type Notation = 'letter' | 'fixed-do';
const KEY = 'tonic.notation';

// Storage can throw (private mode, blocked site data); fall back to the default.
export function getNotation(): Notation {
  try {
    return localStorage.getItem(KEY) === 'fixed-do' ? 'fixed-do' : 'letter';
  } catch {
    return 'letter';
  }
}

export function setNotation(n: Notation): void {
  try {
    localStorage.setItem(KEY, n);
  } catch {
    // Not persisted; the choice still applies for this visit.
  }
}
