// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { inNotation } from '@tonic/engine';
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

/** A letter name from the engine ("F#", "Bb") as the learner reads it: their notation, with ♯ and ♭. */
export const spellName = (name: string) => inNotation(name, getNotation()).replace(/#/g, '♯').replace(/(?<=.)b/g, '♭');
