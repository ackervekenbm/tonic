// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { Trans, useLingui } from '@lingui/react/macro';
import { degreeLabel, degreeToMidi, type Degree, type DegreeIdQuestion } from '@tonic/engine';
import { Check, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { audio } from '../lib/audio';
import { degreeName } from '../lib/degree';
import { isControl } from '../lib/ui';

type Sound = Pick<DegreeIdQuestion, 'key' | 'tonicMidi' | 'timbre'>;

// Keys typed into a text field (a song's title) stay there.
export const isTyping = (t: EventTarget | null) => t instanceof HTMLTextAreaElement || (t instanceof HTMLInputElement && !['checkbox', 'radio', 'button'].includes(t.type));

/**
 * One big button per degree. The note sounds on pointerdown, straight from the handler (no React round-trip),
 * then `onAnswer` runs. Labels follow the sound's mode (♭3 in minor), coloured by number. Keys: 1–7 answer, Space replays, T plays the tonic.
 * With `selects` (practice round) a tap only selects: `onAnswer` previews and highlights; the player's Check (Enter, Space) commits.
 */
export function AnswerPad({
  choices,
  onAnswer,
  onReplay,
  onTonic,
  disabled,
  sound,
  correct,
  chosen,
  lit,
  selected,
  selects,
  compact,
  near,
}: {
  choices: Degree[];
  onAnswer: (d: Degree) => void;
  onReplay: () => void;
  onTonic: () => void;
  disabled: boolean;
  sound: Sound;
  correct?: Degree;
  chosen?: Degree;
  /** The degree currently sounding, lit in sync with the audio. */
  lit?: Degree | null;
  selected?: Degree | null;
  selects?: boolean;
  /** Smaller buttons, for a pad that shares the page with other tools. */
  compact?: boolean;
  /** A MIDI note: each degree previews in the octave nearest it (dictation: the phrase's note at the slot being filled). */
  near?: number;
}) {
  const { t } = useLingui();
  const press = (d: Degree) => {
    if (disabled) return;
    // Selecting plays its own preview.
    const midi = degreeToMidi(sound.key, d, sound.tonicMidi);
    if (!selects) audio.playNow(near === undefined ? midi : midi + 12 * Math.round((near - midi) / 12), sound.timbre);
    onAnswer(d);
  };

  // Latest props for the window listener, which is attached once.
  const latest = useRef({ press, choices, onReplay, onTonic });
  latest.current = { press, choices, onReplay, onTonic };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
      const { press, choices, onReplay, onTonic } = latest.current;
      if (choices.includes(e.key as Degree)) press(e.key as Degree);
      else if (e.key.toLowerCase() === 't') onTonic();
      // A focused button keeps Space for itself (activation).
      else if (e.key === ' ' && !isControl(e.target)) {
        e.preventDefault();
        onReplay();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Four to a row on a phone leaves no room for words under the number: the icon says it (the name is the aria-label).
  const narrow = choices.length > 3 ? 'hidden sm:inline' : '';
  return (
    <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${Math.min(choices.length, 4)}, minmax(0, 1fr))` }}>
      {choices.map((d) => {
        const isCorrect = correct === d;
        const isWrong = chosen === d && !isCorrect;
        const dim = correct !== undefined && !isCorrect && !isWrong;
        const name = degreeName(sound.key.mode, d);
        return (
          <button
            key={d}
            type="button"
            aria-label={t`Degree ${name}`}
            aria-disabled={disabled}
            aria-pressed={selects ? selected === d : undefined}
            onPointerDown={(e) => e.button === 0 && press(d)}
            // Keyboard activation only (detail 0); taps already answered on pointerdown.
            onClick={(e) => e.detail === 0 && press(d)}
            data-lit={lit === d || undefined}
            data-result={isCorrect ? 'right' : isWrong ? 'wrong' : undefined}
            // Feedback: the right one gets the success outline, a wrong pick stays full strength (its label says so, and
            // dimmed it failed contrast), the rest fade.
            className={`relative flex ${compact ? 'h-16' : 'h-16 sm:h-32 [@media(max-height:600px)]:h-14'} flex-col items-center justify-center gap-1 rounded-3xl text-on-degree transition-[transform,opacity] duration-[var(--dur-fast)] ease-[var(--ease-out)] select-none active:scale-95 data-[lit]:scale-105 ${
              dim ? 'opacity-30' : disabled && correct === undefined ? 'opacity-60' : ''
            } ${isCorrect ? 'ring-4 ring-accent ring-offset-4 ring-offset-bg' : selects && selected === d && correct === undefined ? 'ring-4 ring-fg ring-offset-4 ring-offset-bg' : ''}`}
            style={{ backgroundColor: `var(--degree-${d})`, touchAction: 'manipulation' }}
          >
            <span className={`${compact ? 'text-3xl' : 'text-4xl sm:text-6xl sm:[@media(max-height:600px)]:text-3xl'} font-semibold tabular-nums leading-none`}>{degreeLabel(sound.key, d)}</span>
            {isCorrect && (
              <span className="flex items-center gap-1 text-sm font-semibold max-sm:gap-0.5 max-sm:text-xs">
                <Check aria-hidden className="size-4" strokeWidth={3} />
                {/* The status already says Correct when it was the learner's pick. */}
                {chosen !== d && (
                  <span className={narrow}>
                    <Trans>Correct</Trans>
                  </span>
                )}
              </span>
            )}
            {isWrong && (
              <span className="flex items-center gap-1 text-sm font-semibold max-sm:gap-0.5 max-sm:text-xs">
                <X aria-hidden className="size-4" strokeWidth={3} />
                <span className={narrow}>
                  <Trans>Your answer</Trans>
                </span>
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
