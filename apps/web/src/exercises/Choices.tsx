// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { Trans } from '@lingui/react/macro';
import { Check, X } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import type { AnswerProps } from './registry';

const isControl = (t: EventTarget | null) => t instanceof HTMLElement && !!t.closest('button, a, input, select, textarea');

/**
 * Big answer buttons that commit on tap. Keys: 1–n answer, or a choice's own `key` letter; with two choices ←/→ too; Space replays (`replay`).
 * After answering, the right one is marked Correct and a wrong pick Your answer. With `selected` (warm-up preview) a tap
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
  return (
    <div className={`grid gap-3 ${choices.length === 2 ? 'grid-cols-2' : choices.length === 3 ? 'grid-cols-3' : 'grid-cols-2 sm:grid-cols-4'}`}>
      {choices.map(({ id, label, key, name }) => {
        const isCorrect = feedback && answer === id;
        const isWrong = feedback && chosen === id && !isCorrect;
        return (
          <button
            key={id}
            type="button"
            aria-disabled={disabled}
            aria-pressed={selected === undefined ? undefined : selected === id}
            aria-keyshortcuts={key?.toUpperCase()}
            aria-label={name}
            onPointerDown={(e) => e.button === 0 && press(id)}
            // Keyboard activation only (detail 0); taps already answered on pointerdown.
            onClick={(e) => e.detail === 0 && press(id)}
            className={`flex h-24 flex-col items-center justify-center gap-1 rounded-3xl bg-raised px-2 text-2xl font-semibold ring-1 ring-line transition-[transform,opacity] duration-[var(--dur-fast)] ease-[var(--ease-out)] select-none active:scale-95 ${
              feedback && !isCorrect && !isWrong ? 'opacity-30' : disabled && !feedback ? 'opacity-60' : ''
            } ${isCorrect || isWrong ? 'ring-4 ring-fg ring-offset-4 ring-offset-bg' : selected === id ? 'ring-4 ring-accent' : ''}`}
            style={{ touchAction: 'manipulation' }}
          >
            <span>{label}</span>
            {isCorrect && (
              <span className="flex items-center gap-1 text-sm">
                <Check aria-hidden className="size-4" strokeWidth={3} />
                <Trans>Correct</Trans>
              </span>
            )}
            {isWrong && (
              <span className="flex items-center gap-1 text-sm">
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
