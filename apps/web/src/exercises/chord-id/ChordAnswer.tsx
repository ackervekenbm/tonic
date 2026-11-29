// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { romanLabel, type ChordIdQuestion } from '@tonic/engine';
import { Choices } from '../Choices';
import type { AnswerProps } from '../registry';

/** The template's numerals, as they sound in its mode (♭VII, vii°, minor's i). With `onPreview` (warm-up) a tap previews and selects; Check commits. */
export function ChordAnswer({ q, phase, onAnswer, onPreview, onReplay, selected, chosen }: AnswerProps) {
  return (
    <Choices
      choices={(q as ChordIdQuestion).choices.map((id) => ({ id, label: romanLabel(id, q.key!.mode) }))}
      answer={q.answer}
      phase={phase}
      onAnswer={onPreview ?? onAnswer}
      onReplay={onReplay}
      chosen={chosen}
      selected={onPreview ? selected : undefined}
    />
  );
}
