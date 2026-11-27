import type { Degree } from '@tonic/engine';
import { AnswerPad } from '../../components/AnswerPad';
import type { AnswerProps } from '../registry';

/** Degree-id answers: the AnswerPad. With `onPreview` (warm-up) a tap previews and selects; Check (Enter) commits. */
export function DegreeAnswer({ q, phase, onAnswer, onPreview, onReplay, onTonic, selected, chosen, lit }: AnswerProps) {
  return (
    <AnswerPad
      choices={q.choices}
      // Outside the warm-up the pad strikes the chosen note itself on pointerdown.
      onAnswer={onPreview ?? ((d) => onAnswer(d, true))}
      onReplay={onReplay}
      onTonic={onTonic}
      disabled={phase !== 'answering'}
      sound={q}
      correct={phase === 'feedback' ? q.answer : undefined}
      chosen={(chosen as Degree | null) ?? undefined}
      lit={lit as Degree | null}
      selected={onPreview ? (selected as Degree | null) : undefined}
      onCheck={onPreview ? () => selected && onAnswer(selected) : undefined}
    />
  );
}
