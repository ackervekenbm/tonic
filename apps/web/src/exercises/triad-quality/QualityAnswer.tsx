// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { useLingui } from '@lingui/react/macro';
import type { Quality, TriadQualityQuestion } from '@tonic/engine';
import { Choices } from '../Choices';
import type { AnswerProps } from '../registry';

const KEYS: Record<Quality, string> = { major: 'm', minor: 'n', diminished: 'd', augmented: 'a' };

/** Major, Minor, Diminished or Augmented (keys M, N, D, A). With `onPreview` (warm-up) a tap previews and selects; Check commits. */
export function QualityAnswer({ q, phase, onAnswer, onPreview, onReplay, selected, chosen }: AnswerProps) {
  const { t } = useLingui();
  const label: Record<Quality, string> = { major: t`Major`, minor: t`Minor`, diminished: t`Diminished`, augmented: t`Augmented` };
  return (
    <Choices
      choices={(q as TriadQualityQuestion).choices.map((id) => ({ id, label: label[id], key: KEYS[id] }))}
      answer={q.answer}
      phase={phase}
      onAnswer={onPreview ?? onAnswer}
      onReplay={onReplay}
      chosen={chosen}
      selected={onPreview ? selected : undefined}
    />
  );
}
