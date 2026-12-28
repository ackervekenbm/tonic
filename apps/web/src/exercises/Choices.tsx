// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { Trans } from '@lingui/react/macro';
import { Check, X } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import type { AnswerProps } from './registry';
import { isControl } from '../lib/ui';

/**
 * Big answer buttons that commit on tap. Keys: 1–n answer, or a choice's own `key` letter; with two choices ←/→ too; Space replays (`replay`).
 * After answering, the right one is marked Correct and a wrong pick Your answer (its fill dropped, its text full strength). With `selected` (practice round preview) a tap
 * only selects, and the selected one is outlined.
 */
export function Choices({
  choices,
  phase,
  onAnswer,
  onReplay,
  chosen,
  answer,
  replay = true,
  selected,
}: Pick<AnswerProps, 'phase' | 'onAnswer' | 'onReplay' | 'chosen'> & {
  /** `name`: the accessible name, when `label` doesn't read well aloud. */
  choices: { id: string; label: ReactNode; key?: string; name?: string }[];
  answer: string;
  replay?: boolean;
  selected?: string | null;
}) {
  const disabled = phase !== 'answering';
  const press = (id: string) => !disabled && onAnswer(id);
  // Latest props for the window listener, which is attached once.
  const latest = useRef({ press, choices, onReplay, replay });
  latest.current = { press, choices, onReplay, replay };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const { press, choices, onReplay, replay } = latest.current;
      const two = choices.length === 2;
      const lettered = choices.findIndex((c) => c.key === e.key.toLowerCase());
      const i = lettered >= 0 ? lettered : two && e.key === 'ArrowLeft' ? 0 : two && e.key === 'ArrowRight' ? 1 : Number(e.key) - 1;
      if (choices[i]) press(choices[i].id);
      // A focused button keeps Space for itself (activation).
      else if (e.key === ' ' && replay && !isControl(e.target)) {
        e.preventDefault();
        onReplay();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const feedback = phase === 'feedback';
  // Three to a row on a phone: the words go under the icon, smaller, rather than beside it.
  const status = `flex items-center gap-1 text-sm ${choices.length === 3 ? 'max-sm:flex-col max-sm:gap-0 max-sm:text-xs' : ''}`;
  return (
    <div className={`grid gap-3 ${choices.length === 2 ? 'grid-cols-2' : choices.length === 3 ? 'grid-cols-3' : 'grid-cols-2 sm:grid-cols-4'}`}>
      {choices.map(({ id, label, key, name }, i) => {
        const isCorrect = feedback && answer === id;
        const isWrong = feedback && chosen === id && !isCorrect;
        const shortcut = key?.toUpperCase() ?? String(i + 1);
        return (
          <button
            key={id}
            type="button"
            aria-disabled={disabled}
            aria-pressed={selected === undefined ? undefined : selected === id}
            aria-keyshortcuts={shortcut}
            aria-label={name}
            onPointerDown={(e) => e.button === 0 && press(id)}
            // Keyboard activation only (detail 0); taps already answered on pointerdown.
            onClick={(e) => e.detail === 0 && press(id)}
            data-result={isCorrect ? 'right' : isWrong ? 'wrong' : undefined}
            // Feedback: the right one gets the success outline, a wrong pick loses its fill (its text stays readable), the
            // rest fade.
            className={`relative flex min-h-18 flex-col items-center justify-center gap-1 rounded-3xl px-2 py-2 text-2xl font-semibold transition-[transform,opacity] duration-[var(--dur-fast)] ease-[var(--ease-out)] select-none active:scale-95 sm:min-h-24 sm:[@media(max-height:600px)]:min-h-16 ${
              isWrong ? 'bg-transparent' : 'bg-raised'
            } ${feedback && !isCorrect && !isWrong ? 'opacity-30' : disabled && !feedback ? 'opacity-60' : ''} ${isCorrect ? 'ring-4 ring-accent ring-offset-4 ring-offset-bg' : isWrong ? 'ring-2 ring-danger' : selected === id && !feedback ? 'ring-4 ring-fg' : 'ring-1 ring-line'}`}
            style={{ touchAction: 'manipulation' }}
          >
            {/* Its key, for a mouse and keyboard from `sm` up (at 320 px it covers the label); drawn by CSS, so it stays out of the button's text. */}
            <span aria-hidden data-key={shortcut} className="absolute top-2 right-3 hidden text-xs font-medium text-muted after:content-[attr(data-key)] sm:pointer-fine:block" />
            <span>{label}</span>
            {isCorrect && (
              <span className={status}>
                <Check aria-hidden className="size-4" strokeWidth={3} />
                {/* The status already says Correct when it was the learner's pick. */}
                {chosen !== id && <Trans>Correct</Trans>}
              </span>
            )}
            {isWrong && (
              <span className={status}>
                <X aria-hidden className="size-4" strokeWidth={3} />
                <Trans>Your answer</Trans>
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
