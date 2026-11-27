import type { ChordIdQuestion } from '@tonic/engine';
import { Choices } from '../Choices';
import type { AnswerProps } from '../registry';

/** I, IV or V. With `onPreview` (warm-up) a tap previews and selects; Check commits. */
export function ChordAnswer({ q, phase, onAnswer, onPreview, onReplay, selected, chosen }: AnswerProps) {
  return (
    <Choices
      choices={(q as ChordIdQuestion).choices.map((id) => ({ id, label: id }))}
      answer={q.answer}
      phase={phase}
      onAnswer={onPreview ?? onAnswer}
      onReplay={onReplay}
      chosen={chosen}
      selected={onPreview ? selected : undefined}
    />
  );
}
