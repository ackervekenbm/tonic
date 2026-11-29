// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { PC_NAMES, type NoteNameQuestion } from '@tonic/engine';
import { Keyboard, pitchName } from '../../components/Keyboard';
import { getNotation } from '../../lib/notation';
import { Choices } from '../Choices';
import type { AnswerProps } from '../registry';

/** An answer such as 'C#/Db' as the learner reads it: "C♯ / D♭", or "do♯ / re♭" in fixed-do. */
export const displayNoteName = (name: string) => pitchName(60 + PC_NAMES.indexOf(name as (typeof PC_NAMES)[number]), getNotation());

/** Name the marked key: the keyboard (silent, unlabelled) above four names. */
export function NoteNameAnswer({ q, phase, onAnswer, onReplay, chosen, lit }: AnswerProps) {
  const { midi, choices, params } = q as NoteNameQuestion;
  return (
    <div className="grid gap-6">
      <Keyboard labels="none" from={params.range[0]} to={params.range[1]} marked={midi} interactive={false} lit={lit ? [midi] : []} />
      <Choices
        choices={choices.map((id) => ({ id, label: displayNoteName(id) }))}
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
