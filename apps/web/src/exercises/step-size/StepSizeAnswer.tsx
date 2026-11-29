// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { useLingui } from '@lingui/react/macro';
import { Choices } from '../Choices';
import type { AnswerProps } from '../registry';

/** Were the two notes a half or a whole step apart? */
export function StepSizeAnswer({ q, phase, onAnswer, onReplay, chosen }: AnswerProps) {
  const { t } = useLingui();
  const choices = [
    { id: 'half', label: t`Half step` },
    { id: 'whole', label: t`Whole step` },
  ];
  return <Choices choices={choices} answer={q.answer} phase={phase} onAnswer={onAnswer} onReplay={onReplay} chosen={chosen} />;
}
