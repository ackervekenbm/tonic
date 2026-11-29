// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { Trans, useLingui } from '@lingui/react/macro';
import type { HumQuestion } from '@tonic/engine';
import { useEffect, useRef, useState } from 'react';
import { Keyboard } from '../../components/Keyboard';
import { Choices } from '../Choices';
import type { AnswerProps } from '../registry';

const isControl = (t: EventTarget | null) => t instanceof HTMLElement && !!t.closest('button, a, input, select, textarea');
const shape = 'inline-flex h-14 items-center justify-center rounded-full px-6 text-lg font-medium transition-transform duration-[var(--dur-fast)] active:scale-95 disabled:opacity-60';
const pill = `${shape} bg-raised ring-1 ring-line hover:bg-line`;

/**
 * Hum the asked degree, Reveal it, then grade yourself (the answer is the grade). Before Reveal the keyboard is an
 * alternative: home is marked 1 (an anchor hum: no labels) and taps play. Keys: R reveals, 1–3 grade (after Reveal), Space replays.
 */
export function HumAnswer({ q, phase, onAnswer, onReplay, onReveal, revealed = false }: AnswerProps) {
  const { t } = useLingui();
  const { key, tonicMidi, timbre, prompt } = q as HumQuestion;
  const [keys, setKeys] = useState(false);
  const answering = phase === 'answering';
  // Latest props for the window listener, which is attached once.
  const latest = useRef({ onReveal, onReplay });
  latest.current = { onReveal, onReplay };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'r' || e.key === 'R') latest.current.onReveal?.();
      // A focused button keeps Space for itself (activation).
      else if (e.key === ' ' && !isControl(e.target)) {
        e.preventDefault();
        latest.current.onReplay();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const grades = [
    { id: 'nailed', label: t`Nailed it` },
    { id: 'close', label: t`Close` },
    { id: 'missed', label: t`Missed` },
  ];
  return (
    <div className="grid gap-4">
      {(keys || revealed) && (
        // Taps play in the feedback too, without "tap anywhere to continue".
        <div onPointerDown={(e) => e.stopPropagation()}>
          {/* An anchor hum has no key: unlabelled keys, down to the low E string. */}
          <Keyboard
            from={key ? 48 : 36}
            to={72}
            labels={key ? 'tonic' : 'none'}
            keyRef={key ?? undefined}
            tonicMidi={tonicMidi ?? undefined}
            lit={revealed ? [prompt[0]!.midi] : []}
            scrollTo={revealed ? prompt[0]!.midi : (tonicMidi ?? 60)}
            playOnPress
            timbre={timbre}
          />
        </div>
      )}
      {revealed ? (
        answering && <Choices choices={grades} answer="" phase={phase} onAnswer={onAnswer} onReplay={onReplay} chosen={null} replay={false} />
      ) : (
        <div className="flex flex-wrap justify-center gap-3">
          <button type="button" className={`${shape} bg-accent text-on-accent`} disabled={!answering} onClick={onReveal}>
            <Trans>Reveal</Trans>
          </button>
          {!keys && (
            <button type="button" className={pill} disabled={!answering} onClick={() => setKeys(true)}>
              <Trans>Use the keyboard instead</Trans>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
