import { Trans, useLingui } from '@lingui/react/macro';
import { degreeToMidi, type Degree, type DegreeIdQuestion } from '@tonic/engine';
import { Check, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { audio } from '../lib/audio';

type Sound = Pick<DegreeIdQuestion, 'key' | 'tonicMidi' | 'timbre'>;

const isControl = (t: EventTarget | null) => t instanceof HTMLElement && !!t.closest('button, a, input, select, textarea');

/**
 * One big button per degree. The note sounds on pointerdown, straight from the handler (no React round-trip),
 * then `onAnswer` runs. Keys: 1–7 answer, Space replays, T plays the tonic.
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
}) {
  const { t } = useLingui();
  const press = (d: Degree) => {
    if (disabled) return;
    audio.playNow(degreeToMidi(sound.key, d, sound.tonicMidi), sound.timbre);
    onAnswer(d);
  };

  // Latest props for the window listener, which is attached once.
  const latest = useRef({ press, choices, onReplay, onTonic });
  latest.current = { press, choices, onReplay, onTonic };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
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

  return (
    <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${Math.min(choices.length, 4)}, minmax(0, 1fr))` }}>
      {choices.map((d) => {
        const isCorrect = correct === d;
        const isWrong = chosen === d && !isCorrect;
        const dim = correct !== undefined && !isCorrect && !isWrong;
        return (
          <button
            key={d}
            type="button"
            aria-label={t`Degree ${d}`}
            aria-disabled={disabled}
            onPointerDown={(e) => e.button === 0 && press(d)}
            // Keyboard activation only (detail 0); taps already answered on pointerdown.
            onClick={(e) => e.detail === 0 && press(d)}
            data-lit={lit === d || undefined}
            className={`relative flex h-32 flex-col items-center justify-center gap-1 rounded-3xl text-on-degree transition-[transform,opacity] duration-[var(--dur-fast)] ease-[var(--ease-out)] select-none active:scale-95 data-[lit]:scale-105 sm:h-36 ${
              dim ? 'opacity-30' : disabled && correct === undefined ? 'opacity-60' : ''
            } ${isCorrect || isWrong ? 'ring-4 ring-fg ring-offset-4 ring-offset-bg' : ''}`}
            style={{ backgroundColor: `var(--degree-${d})`, touchAction: 'manipulation' }}
          >
            <span className="text-6xl font-semibold tabular-nums leading-none">{d}</span>
            {isCorrect && (
              <span className="flex items-center gap-1 text-sm font-semibold">
                <Check aria-hidden className="size-4" strokeWidth={3} />
                <Trans>Correct</Trans>
              </span>
            )}
            {isWrong && (
              <span className="flex items-center gap-1 text-sm font-semibold">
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
