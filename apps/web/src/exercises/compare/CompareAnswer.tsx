// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { useLingui } from '@lingui/react/macro';
import { Choices } from '../Choices';
import type { AnswerProps } from '../registry';

/** Was the second note higher or lower? */
export function CompareAnswer({ q, phase, onAnswer, onReplay, chosen }: AnswerProps) {
  const { t } = useLingui();
  const choices = [
    { id: 'higher', label: t`Higher` },
    { id: 'lower', label: t`Lower` },
  ];
  return <Choices choices={choices} answer={q.answer} phase={phase} onAnswer={onAnswer} onReplay={onReplay} chosen={chosen} />;
}
