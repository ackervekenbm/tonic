// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { promptTonic, type Degree, type DegreeIdQuestion } from '@tonic/engine';
import { AnswerPad } from '../../components/AnswerPad';
import type { AnswerProps } from '../registry';

/** Degree-id answers: the AnswerPad. With `onPreview` (warm-up) a tap previews and selects; Check (Enter) commits. */
export function DegreeAnswer({ q: question, phase, onAnswer, onPreview, onReplay, onTonic, selected, chosen, lit }: AnswerProps) {
  const q = question as DegreeIdQuestion;
  return (
    <AnswerPad
      choices={q.choices}
      // Outside the warm-up the pad strikes the chosen note itself on pointerdown.
      onAnswer={onPreview ?? ((d) => onAnswer(d, true))}
      onReplay={onReplay}
      onTonic={onTonic}
      disabled={phase !== 'answering'}
      // A bass question's pad plays its notes low too.
      sound={{ key: q.key, tonicMidi: promptTonic(q), timbre: q.timbre }}
      correct={phase === 'feedback' ? q.answer : undefined}
      chosen={(chosen as Degree | null) ?? undefined}
      lit={lit as Degree | null}
      selected={onPreview ? (selected as Degree | null) : undefined}
      onCheck={onPreview ? () => selected && onAnswer(selected) : undefined}
    />
  );
}
