// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { useLingui } from '@lingui/react/macro';
import type { Mode, ModeIdQuestion } from '@tonic/engine';
import { Choices } from '../Choices';
import type { AnswerProps } from '../registry';

const KEYS: Record<Mode, string> = { major: 'm', minor: 'n', mixolydian: 'x', dorian: 'd' };

/** One big button per mode asked; keys M, N, X and D. */
export function ModeAnswer({ q, phase, onAnswer, onReplay, chosen }: AnswerProps) {
  const { t } = useLingui();
  const labels: Record<Mode, string> = { major: t`Major`, minor: t`Minor`, mixolydian: t`Mixolydian`, dorian: t`Dorian` };
  const choices = (q as ModeIdQuestion).choices.map((id) => ({ id, label: labels[id], key: KEYS[id] }));
  return <Choices choices={choices} answer={q.answer} phase={phase} onAnswer={onAnswer} onReplay={onReplay} chosen={chosen} />;
}
