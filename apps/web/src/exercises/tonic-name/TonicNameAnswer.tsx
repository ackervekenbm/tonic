// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { PC_NAMES } from '@tonic/engine';
import { Keyboard } from '../../components/Keyboard';
import type { AnswerProps } from '../registry';

const C4 = 60;
const midiOf = (name: string) => C4 + PC_NAMES.indexOf(name as (typeof PC_NAMES)[number]);

/**
 * Name home's letter: one octave of named keys, tap to answer. The keys stay silent (a sound would give the pitch
 * away); after answering home is marked, and the feedback (home, then the anchor) lights the sounding key.
 */
export function TonicNameAnswer({ q, phase, onAnswer, lit }: AnswerProps) {
  return (
    <Keyboard
      from={C4}
      to={C4 + 11}
      labels="names"
      marked={phase === 'feedback' ? midiOf(q.answer) : undefined}
      lit={lit ? [midiOf(lit)] : []}
      onKey={(m) => phase === 'answering' && onAnswer(PC_NAMES[m % 12]!)}
    />
  );
}
