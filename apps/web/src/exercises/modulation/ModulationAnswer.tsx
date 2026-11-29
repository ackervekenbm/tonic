// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import type { ModulationMove, ModulationQuestion } from '@tonic/engine';
import { Choices } from '../Choices';
import type { AnswerProps } from '../registry';

/** A move as the buttons and feedback name it. */
export const moveName = (m: ModulationMove) =>
  ({ 'up-half': t`Up a half step`, 'up-whole': t`Up a whole step`, 'to-relative-minor': t`To the relative minor`, 'up-fourth': t`Up a fourth` })[m];

/** One button per move; keys 1–n. With `onPreview` (warm-up) a tap plays that move from the same key and selects it; Check commits. */
export function ModulationAnswer({ q, phase, onAnswer, onPreview, onReplay, selected, chosen }: AnswerProps) {
  const choices = (q as ModulationQuestion).choices.map((id) => ({
    id,
    name: moveName(id),
    label: (
      <span className="flex flex-col items-center gap-1 text-xl">
        {moveName(id)}
        {onPreview && (
          <span aria-hidden className="text-xs font-normal text-muted">
            <Trans>Play</Trans>
          </span>
        )}
      </span>
    ),
  }));
  return (
    <Choices
      choices={choices}
      answer={q.answer}
      phase={phase}
      onAnswer={onPreview ?? onAnswer}
      onReplay={onReplay}
      chosen={chosen}
      selected={onPreview ? selected : undefined}
    />
  );
}
