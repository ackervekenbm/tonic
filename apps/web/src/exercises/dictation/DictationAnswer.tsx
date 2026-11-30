// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { Trans, useLingui } from '@lingui/react/macro';
import { align, noteOctave, phraseOf, type Aligned, type Degree, type DictationQuestion, type Mode } from '@tonic/engine';
import { Check, Delete, Play, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AnswerPad } from '../../components/AnswerPad';
import { DegreeBadge } from '../../components/DegreeBadge';
import { audio } from '../../lib/audio';
import { degreeName, octaveName } from '../../lib/degree';
import type { AnswerProps } from '../registry';

type Badge = Parameters<typeof DegreeBadge>[0]['degree'];
type Playing = { row: 'yours' | 'phrase'; index: number } | null;
const isControl = (t: EventTarget | null) => t instanceof HTMLElement && !!t.closest('button, a, input, select, textarea');
const pill = 'inline-flex h-11 items-center gap-2 rounded-full bg-raised px-5 font-medium ring-1 ring-line transition-transform duration-[var(--dur-fast)] hover:bg-line active:scale-95 disabled:opacity-60';
const SETTLE_MS = 400; // the second tap of a double tap on Check lands on a Play button
// The sounding note grows while it sounds; never a black ring, which read as the slot still being selected.
const grow = 'scale-115';
const badge = (mode: Mode, d: Degree, size?: 'xs', octave = 0) => (
  // The slot says its note once, in its own words.
  <span aria-hidden>
    <DegreeBadge degree={Number(d) as Badge} size={size} mode={mode} octave={octave} />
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
 * After Check your notes are lined up with the phrase (`align`): each shows ✓ or ✗ and, when wrong, the phrase's note under
 * it; a note you missed gets an empty slot of its own, with the phrase's note under it. The phrase's notes (and yours where
 * right) carry a dot under a low note and over a high one: your own entries have no octave. Play yours and Play the phrase
 * follow; the sounding note's slot grows.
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
  const lined = feedback ? align(q, chosen) : [];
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

  // After Check: one item per written note and per missed phrase note, in order.
  const result = (a: Aligned, k: number): ReactNode => {
    const d = a.mine === null ? null : written[a.mine]!;
    const it = a.it === null ? null : q.notes[a.it]!;
    const ok = d !== null && d === it;
    const octave = a.it === null ? 0 : noteOctave(q, a.it);
    const pos = (a.mine ?? 0) + 1;
    const dn = d && degreeName(mode, d), itn = it && octaveName(mode, it, octave);
    // Your note rings when yours plays, and when the phrase plays it if it was right; the phrase's own badge otherwise.
    const mine = !!sounding && ((sounding.row === 'yours' && sounding.index === a.mine) || (ok && sounding.row === 'phrase' && sounding.index === a.it));
    const theirs = !ok && sounding?.row === 'phrase' && sounding.index === a.it;
    // A missed note's place among yours: how many of your notes come before it.
    const before = lined.slice(0, k).filter((x) => x.mine !== null).length, after = before + 1;
    const missed = before === 0 ? t`A note you missed, before note 1: ${itn}` : before === written.length ? t`A note you missed, after note ${before}: ${itn}` : t`A note you missed, between notes ${before} and ${after}: ${itn}`;
    const said = ok ? t`Note ${pos}: ${itn}, right` : d === null ? missed : it === null ? t`Note ${pos}: you wrote ${dn}, an extra note` : t`Note ${pos}: you wrote ${dn}, it was ${itn}`;
    // Compact, so 16 notes plus a missed one fit two rows on a phone (nine to a row on an iPhone SE); only a wrong note's column grows by its correction.
    return (
      <div key={k} role="listitem" data-result={ok ? 'right' : d === null ? 'missed' : 'wrong'} data-playing={mine || undefined} className="flex w-[1.625rem] flex-col items-center gap-0.5 sm:w-9 sm:gap-1 [@media(max-height:600px)]:w-[1.625rem] [@media(max-height:600px)]:gap-0.5">
        {d === null ? (
          <span className="size-[1.625rem] rounded-lg border-2 border-dashed border-danger sm:size-9 sm:rounded-xl [@media(max-height:600px)]:size-[1.625rem] [@media(max-height:600px)]:rounded-lg" />
        ) : (
          <span className={`rounded-lg ring-2 sm:rounded-xl [@media(max-height:600px)]:rounded-lg transition-transform duration-[var(--dur-fast)] ${ok ? 'ring-accent' : 'ring-danger'} ${mine ? grow : ''}`}>{badge(mode, d, 'xs', ok ? octave : 0)}</span>
        )}
        {ok ? <Check aria-hidden className="size-3 text-accent sm:size-4" strokeWidth={3} /> : <X aria-hidden className="size-3 text-danger sm:size-4" strokeWidth={3} />}
        {!ok && it && <span data-playing={theirs || undefined} className={`rounded-lg sm:rounded-xl [@media(max-height:600px)]:rounded-lg transition-transform duration-[var(--dur-fast)] ${theirs ? grow : ''}`}>{badge(mode, it, 'xs', octave)}</span>}
        {it === null && (
          <span aria-hidden className="text-[0.6875rem] leading-4 text-muted">
            {t`extra`}
          </span>
        )}
        <span className="sr-only">{said}</span>
      </div>
    );
  };

  const slot = (i: number): ReactNode => {
    const d = written[i] ?? null;
    const pos = i + 1;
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

  const items = feedback ? lined.map(result) : Array.from({ length: n }, (_, i) => slot(i));

  return (
    <div className="grid gap-3 sm:gap-4 [@media(max-height:600px)]:gap-2">
      {/* The last note entered, while writing; after Check the result list says each note, so this stays empty. */}
      <p aria-live="polite" className="sr-only">
        {feedback ? '' : said}
      </p>
      {feedback ? (
        // After Check: one compact row across the full width, wrapping anywhere (a missed note shifts every group of four).
        <div role="list" aria-label={t`Your phrase`} className="flex flex-wrap items-start justify-center gap-x-1 gap-y-1.5 sm:gap-x-2 sm:gap-y-3">
          {items}
        </div>
      ) : (
        // Groups of four, so long phrases wrap at bar-like places; one gap throughout, so a group's end doesn't read as a gap in the phrase.
        <div role="list" aria-label={t`Your phrase`} className="flex flex-wrap justify-center gap-x-2 gap-y-1.5 sm:gap-y-3">
          {Array.from({ length: Math.ceil(items.length / 4) }, (_, g) => (
            <div key={g} className="flex gap-2">
              {items.slice(g * 4, g * 4 + 4)}
            </div>
          ))}
        </div>
      )}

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

      {/* Disabled after Check, so on a phone (or a short screen, a phone on its side) it gives its room to the result: 16 notes, a missed one and the lines above. */}
      <div ref={box} className={feedback ? 'max-sm:hidden [@media(max-height:600px)]:hidden' : undefined}>
        <AnswerPad choices={q.choices} onAnswer={enter} onReplay={onReplay} onTonic={onTonic} disabled={!answering} sound={q} near={active === null ? undefined : q.prompt[active]?.midi} />
      </div>
    </div>
  );
}
