// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { useLingui } from '@lingui/react/macro';
import type { KeySignatureQuestion } from '@tonic/engine';
import { keyLabel, signatureText } from '../../components/CircleOfFifths';
import { Choices } from '../Choices';
import type { AnswerProps } from '../registry';

/** Name the major (or minor) key of a signature: the signature as a row of ♯ or ♭ and in words, above four keys. */
export function KeySignatureAnswer({ q, phase, onAnswer, onReplay, chosen }: AnswerProps) {
  const { t } = useLingui();
  const { sharps, flats, choices, params } = q as KeySignatureQuestion;
  const glyphs = Array.from({ length: sharps || flats }, () => (sharps ? '♯' : '♭'));
  return (
    <div className="grid gap-6">
      <div className="grid justify-items-center gap-2">
        {/* No staff: the course reads no notation, so the symbols stand alone. */}
        <svg aria-hidden viewBox={`0 0 ${Math.max(glyphs.length, 1) * 28} 48`} className="h-12">
          {glyphs.map((g, i) => (
            <text key={i} x={i * 28 + 14} y={38} textAnchor="middle" className="fill-fg text-[36px]">
              {g}
            </text>
          ))}
        </svg>
        <p className="text-lg font-medium">{signatureText({ sharps, flats })}</p>
      </div>
      <Choices
        choices={choices.map((id) => ({ id, label: params.mode === 'minor' ? t`${keyLabel(id, 'minor')} minor` : t`${keyLabel(id)} major` }))}
        answer={q.answer}
        phase={phase}
        onAnswer={onAnswer}
        onReplay={onReplay}
        chosen={chosen}
        replay={false}
      />
    </div>
  );
}
