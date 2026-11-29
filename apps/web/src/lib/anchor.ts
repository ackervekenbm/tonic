// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { DEFAULT_ANCHOR_MIDI } from '@tonic/engine';

/** The note the learner keeps in their head to name home's letter (lesson mel-anchors). */
export type Anchor = { midi: number; label: string };
export const ANCHOR_LABEL_MAX = 40;
export const DEFAULT_ANCHOR: Anchor = { midi: DEFAULT_ANCHOR_MIDI, label: 'A, the tuning note' };
const key = (userId: string) => `tonic.anchor.${userId}`;

/** Per user; the default until chosen. Storage can throw or hold junk, so fall back to the default. */
export function getAnchor(userId: string): Anchor {
  if (!userId) return DEFAULT_ANCHOR; // no signed-in user: nothing to read
  try {
    const a = JSON.parse(localStorage.getItem(key(userId)) ?? 'null') as Partial<Anchor> | null;
    return a && Number.isInteger(a.midi) && a.midi! >= 0 && a.midi! <= 127 && typeof a.label === 'string'
      ? { midi: a.midi!, label: a.label.slice(0, ANCHOR_LABEL_MAX) }
      : DEFAULT_ANCHOR;
  } catch {
    return DEFAULT_ANCHOR;
  }
}

export function setAnchor(userId: string, a: Anchor): void {
  if (!userId) return;
  try {
    localStorage.setItem(key(userId), JSON.stringify({ midi: a.midi, label: a.label.slice(0, ANCHOR_LABEL_MAX) }));
  } catch {
    // Not saved: the default applies.
  }
}
