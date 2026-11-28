import { Trans, useLingui } from '@lingui/react/macro';
import { compare, phrase, type Degree, type DictationQuestion } from '@tonic/engine';
import { Check, Delete, Play, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { AnswerPad } from '../../components/AnswerPad';
import { DegreeBadge } from '../../components/DegreeBadge';
import { audio } from '../../lib/audio';
import type { AnswerProps } from '../registry';

type Badge = Parameters<typeof DegreeBadge>[0]['degree'];
const isControl = (t: EventTarget | null) => t instanceof HTMLElement && !!t.closest('button, a, input, select, textarea');
const pill = 'inline-flex h-11 items-center gap-2 rounded-full bg-raised px-5 font-medium ring-1 ring-line transition-transform duration-[var(--dur-fast)] hover:bg-line active:scale-95 disabled:opacity-60';

/** A written phrase ("1-3-2") as notes from time 0. */
export const phraseOf = (q: DictationQuestion, answer: string) => phrase(q.key, q.tonicMidi, answer.split('-') as Degree[]);

/** Fresh slots for each question: the player keeps one answer component across questions of a kind. */
export function DictationAnswer(props: AnswerProps) {
  return <Dictation key={`${props.q.templateId}:${props.q.seed}`} {...props} />;
}

/**
 * One slot per note, filled by the degree pad (a tap plays the degree in the key). Tap a filled slot to rewrite it.
 * Keys: 1–7 enter, Backspace deletes, Enter checks, Space replays, T plays the tonic (the last two via AnswerPad).
 * After Check each slot shows ✓ or ✗, with Play yours and Play the phrase.
 */
function Dictation({ q: question, phase, onAnswer, onReplay, onTonic, chosen }: AnswerProps) {
  const { t } = useLingui();
  const q = question as DictationQuestion;
  const n = q.notes.length;
  const [notes, setNotes] = useState<Degree[]>([]);
  // A filled slot picked for rewriting; otherwise the pad fills the next empty one.
  const [rewrite, setRewrite] = useState<number | null>(null);
  const answering = phase === 'answering';
  const feedback = phase === 'feedback' && chosen !== null;
  const full = notes.length === n;
  const active = rewrite ?? (full ? null : notes.length);

  const enter = (d: Degree) => {
    if (!answering || active === null) return;
    setNotes((ns) => (rewrite === null ? [...ns, d] : ns.map((x, i) => (i === rewrite ? d : x))));
    setRewrite(null);
  };
  const erase = () => {
    if (!answering) return;
    setNotes((ns) => ns.slice(0, -1));
    setRewrite(null);
  };
  const check = () => answering && full && onAnswer(notes.join('-'));

  const box = useRef<HTMLDivElement>(null);
  // Latest handlers for the window listener, which is attached once.
  const latest = useRef({ erase, check });
  latest.current = { erase, check };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'Backspace') latest.current.erase();
      // Over a focused degree it checks instead of entering that degree again; other controls keep their Enter.
      else if (e.key === 'Enter' && (!isControl(e.target) || box.current?.contains(e.target as Node))) {
        e.preventDefault();
        latest.current.check();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const written = feedback ? (chosen.split('-') as Degree[]) : notes;
  const right = feedback ? compare(q, chosen) : [];
  const play = (answer: string) => {
    audio.stopAll();
    audio.play(phraseOf(q, answer), q.timbre);
  };
  // Taps on these never reach "tap anywhere to continue".
  const stay = { onPointerDown: (e: { stopPropagation(): void }) => e.stopPropagation() };

  return (
    <div className="grid gap-4">
      <ol aria-label={t`Your phrase`} className="flex flex-wrap justify-center gap-2">
        {Array.from({ length: n }, (_, i) => {
          const d = written[i];
          const pos = i + 1;
          if (feedback) {
            const ok = right[i]!;
            const it = q.notes[i]!;
            return (
              <li key={i} data-result={ok ? 'right' : 'wrong'} className="flex flex-col items-center gap-1">
                <span className={`rounded-xl ring-2 ${ok ? 'ring-accent' : 'ring-danger'}`}>
                  <DegreeBadge degree={Number(d) as Badge} />
                </span>
                {ok ? <Check aria-hidden className="size-4 text-accent" strokeWidth={3} /> : <X aria-hidden className="size-4 text-danger" strokeWidth={3} />}
                {!ok && <DegreeBadge degree={Number(it) as Badge} size="sm" />}
                <span className="sr-only">{ok ? t`Note ${pos}: ${d}, right` : t`Note ${pos}: you wrote ${d}, it was ${it}`}</span>
              </li>
            );
          }
          return (
            <li key={i}>
              <button
                type="button"
                aria-label={d ? t`Note ${pos}: ${d}, tap to change` : t`Note ${pos}: empty`}
                aria-current={active === i || undefined}
                disabled={!answering || !d}
                onClick={() => setRewrite(i)}
                className={`grid size-10 place-items-center rounded-xl ${active === i ? 'ring-2 ring-fg ring-offset-2 ring-offset-bg' : ''} ${d ? '' : 'border-2 border-dashed border-line'}`}
              >
                {d && <DegreeBadge degree={Number(d) as Badge} />}
              </button>
            </li>
          );
        })}
      </ol>

      {feedback ? (
        <div className="flex flex-wrap justify-center gap-3">
          <button type="button" className={pill} {...stay} onClick={() => play(chosen)}>
            <Play aria-hidden className="size-4" />
            <Trans>Play yours</Trans>
          </button>
          <button type="button" className={pill} {...stay} onClick={() => play(q.answer)}>
            <Play aria-hidden className="size-4" />
            <Trans>Play the phrase</Trans>
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap justify-center gap-3">
          <button type="button" className={pill} disabled={!answering || !notes.length} onClick={erase}>
            <Delete aria-hidden className="size-4" />
            <Trans>Backspace</Trans>
          </button>
          <button type="button" className={`${pill} bg-accent text-on-accent ring-0 hover:bg-accent`} disabled={!answering || !full} onClick={check}>
            <Trans>Check</Trans>
          </button>
        </div>
      )}

      <div ref={box}>
        <AnswerPad
          choices={q.choices}
          onAnswer={enter}
          onReplay={onReplay}
          onTonic={onTonic}
          disabled={!answering}
          sound={q}
        />
      </div>
    </div>
  );
}
