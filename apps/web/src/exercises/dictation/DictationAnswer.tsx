// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { Trans, useLingui } from '@lingui/react/macro';
import { compare, phraseOf, type Degree, type DictationQuestion, type Mode } from '@tonic/engine';
import { Check, Delete, Play, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AnswerPad } from '../../components/AnswerPad';
import { DegreeBadge } from '../../components/DegreeBadge';
import { audio } from '../../lib/audio';
import { degreeName } from '../../lib/degree';
import type { AnswerProps } from '../registry';

type Badge = Parameters<typeof DegreeBadge>[0]['degree'];
type Playing = { row: 'yours' | 'phrase'; index: number } | null;
const isControl = (t: EventTarget | null) => t instanceof HTMLElement && !!t.closest('button, a, input, select, textarea');
const pill = 'inline-flex h-11 items-center gap-2 rounded-full bg-raised px-5 font-medium ring-1 ring-line transition-transform duration-[var(--dur-fast)] hover:bg-line active:scale-95 disabled:opacity-60';
const SETTLE_MS = 400; // the second tap of a double tap on Check lands on a Play button
// The sounding note grows while it sounds; never a black ring, which read as the slot still being selected.
const grow = 'scale-115';
const badge = (mode: Mode, d: Degree, size?: 'sm') => (
  // The slot says its note once, in its own words.
  <span aria-hidden>
    <DegreeBadge degree={Number(d) as Badge} size={size} mode={mode} />
  </span>
);
// The player's feedback lights "yours:<i>" or "phrase:<i>" (see SOUND.dictation.lit).
const parse = (lit: string | null): Playing => {
  const [row, i] = lit?.split(':') ?? [];
  return row === 'yours' || row === 'phrase' ? { row, index: Number(i) } : null;
};

/** Fresh slots for each question: the player keeps one answer component across questions of a kind. */
export function DictationAnswer(props: AnswerProps) {
  return <Dictation key={`${props.q.templateId}:${props.q.seed}`} {...props} />;
}

/**
 * One slot per note, filled by the degree pad (a tap plays the degree in the key). Tap a slot to rewrite it.
 * Keys: 1–7 enter, Backspace deletes, Enter checks, Space replays, T plays the tonic (the last two via AnswerPad).
 * After Check each slot shows ✓ or ✗, with Play yours and Play the phrase; the sounding note's slot grows.
 */
function Dictation({ q: question, phase, onAnswer, onReplay, onTonic, chosen, lit }: AnswerProps) {
  const { t } = useLingui();
  const q = question as DictationQuestion;
  const n = q.notes.length;
  const mode = q.key.mode;
  const [notes, setNotes] = useState<(Degree | null)[]>(() => Array<null>(n).fill(null));
  // A slot picked for rewriting; otherwise the pad fills the first empty one.
  const [rewrite, setRewrite] = useState<number | null>(null);
  const [said, setSaid] = useState('');
  // Set by the Play buttons; from then on they light the slots, not the player's feedback.
  const [playing, setPlaying] = useState<Playing>(null);
  const [own, setOwn] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const checkedAt = useRef(0);
  const answering = phase === 'answering';
  const feedback = phase === 'feedback' && chosen !== null;
  const empty = notes.indexOf(null);
  const full = empty === -1;
  const active = rewrite ?? (full ? null : empty);

  const enter = (d: Degree) => {
    if (!answering || active === null) return;
    setNotes((ns) => ns.map((x, i) => (i === active ? d : x)));
    setRewrite(null);
    const pos = active + 1;
    const name = degreeName(mode, d);
    setSaid(t`Note ${pos} of ${n}: ${name}`);
  };
  // In rewrite, the picked slot (which stays picked); otherwise the last filled one.
  const erase = () => {
    if (!answering) return;
    const i = rewrite ?? notes.findLastIndex((x) => x !== null);
    if (i >= 0) setNotes((ns) => ns.map((x, j) => (j === i ? null : x)));
  };
  const check = () => {
    if (!answering || !full) return;
    checkedAt.current = Date.now();
    onAnswer(notes.join('-'));
  };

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
    return () => {
      window.removeEventListener('keydown', onKey);
      timers.current.forEach(clearTimeout);
    };
  }, []);

  const written = feedback ? (chosen.split('-') as Degree[]) : notes;
  const right = feedback ? compare(q, chosen) : [];
  const play = (row: 'yours' | 'phrase') => {
    if (!feedback || Date.now() - checkedAt.current < SETTLE_MS) return;
    audio.stopAll();
    timers.current.forEach(clearTimeout);
    const events = phraseOf(q, row === 'yours' ? chosen : q.answer);
    const { startsAt } = audio.play(events, q.timbre);
    const at = (time: number) => (startsAt + time - audio.currentTime()) * 1000;
    const last = events.at(-1)!;
    timers.current = [
      ...events.map((e, index) => setTimeout(() => setPlaying({ row, index }), at(e.time))),
      setTimeout(() => setPlaying(null), at(last.time + last.duration)),
    ];
    setOwn(true);
  };
  const sounding = own ? playing : parse(lit);
  // Taps on these never reach "tap anywhere to continue".
  const stay = { onPointerDown: (e: { stopPropagation(): void }) => e.stopPropagation() };

  const slot = (i: number): ReactNode => {
    const d = written[i] ?? null;
    const pos = i + 1;
    if (feedback && d) {
      const ok = right[i]!;
      const it = q.notes[i]!;
      const dn = degreeName(mode, d), itn = degreeName(mode, it);
      // The phrase's note i rings its correct badge, or the slot when it was right.
      const mine = sounding?.index === i && (sounding.row === 'yours' || ok);
      const theirs = sounding?.index === i && sounding.row === 'phrase' && !ok;
      return (
        <div key={i} role="listitem" data-result={ok ? 'right' : 'wrong'} data-playing={mine || undefined} className="flex h-24 w-11 flex-col items-center gap-1">
          <span className={`rounded-xl ring-2 transition-transform duration-[var(--dur-fast)] ${ok ? 'ring-accent' : 'ring-danger'} ${mine ? grow : ''}`}>{badge(mode, d)}</span>
          {ok ? <Check aria-hidden className="size-4 text-accent" strokeWidth={3} /> : <X aria-hidden className="size-4 text-danger" strokeWidth={3} />}
          {!ok && <span data-playing={theirs || undefined} className={`rounded-lg transition-transform duration-[var(--dur-fast)] ${theirs ? grow : ''}`}>{badge(mode, it, 'sm')}</span>}
          <span className="sr-only">{ok ? t`Note ${pos}: ${dn}, right` : t`Note ${pos}: you wrote ${dn}, it was ${itn}`}</span>
        </div>
      );
    }
    const dn = d && degreeName(mode, d);
    return (
      <div key={i} role="listitem">
        <button
          type="button"
          aria-label={dn ? t`Note ${pos}: ${dn}, tap to change` : t`Note ${pos}: empty`}
          aria-current={active === i || undefined}
          disabled={!answering}
          onClick={() => setRewrite(i)}
          className={`grid size-11 place-items-center rounded-xl ${active === i ? 'ring-2 ring-fg ring-offset-2 ring-offset-bg' : ''} ${d ? '' : 'border-2 border-dashed border-line'}`}
        >
          {d && badge(mode, d)}
        </button>
      </div>
    );
  };

  return (
    <div className="grid gap-3 sm:gap-4 [@media(max-height:600px)]:gap-2">
      <p aria-live="polite" className="sr-only">
        {said}
      </p>
      {/* Groups of four, so long phrases wrap at bar-like places; one gap throughout, so a group's end doesn't read as a gap in the phrase. */}
      <div role="list" aria-label={t`Your phrase`} className="flex flex-wrap justify-center gap-x-2 gap-y-1.5 sm:gap-y-3">
        {Array.from({ length: Math.ceil(n / 4) }, (_, g) => (
          <div key={g} className="flex gap-2">
            {Array.from({ length: Math.min(4, n - g * 4) }, (_, j) => slot(g * 4 + j))}
          </div>
        ))}
      </div>

      {feedback ? (
        // Smaller on a phone so both fit one row (iPhone SE) and the feedback above, "Key: …" included, stays in view.
        <div className="flex flex-wrap justify-center gap-2 sm:gap-3">
          <button type="button" className={`${pill} max-sm:px-3 max-sm:text-sm`} {...stay} onClick={() => play('yours')}>
            <Play aria-hidden className="size-4" />
            <Trans>Play yours</Trans>
          </button>
          <button type="button" className={`${pill} max-sm:px-3 max-sm:text-sm`} {...stay} onClick={() => play('phrase')}>
            <Play aria-hidden className="size-4" />
            <Trans>Play the phrase</Trans>
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap justify-center gap-3">
          <button type="button" className={pill} disabled={!answering || (rewrite === null && notes.every((x) => x === null))} onClick={erase}>
            <Delete aria-hidden className="size-4" />
            <Trans>Backspace</Trans>
          </button>
          <button type="button" className={`${pill} bg-accent text-on-accent ring-0 hover:bg-accent`} disabled={!answering || !full} onClick={check}>
            <Trans>Check</Trans>
          </button>
        </div>
      )}

      <div ref={box}>
        <AnswerPad choices={q.choices} onAnswer={enter} onReplay={onReplay} onTonic={onTonic} disabled={!answering} sound={q} near={active === null ? undefined : q.prompt[active]?.midi} />
      </div>
    </div>
  );
}
