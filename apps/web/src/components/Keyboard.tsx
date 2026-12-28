// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { useLingui } from '@lingui/react/macro';
import { degreeLabel, MODE_OFFSETS, noteName, NOW_DURATION, type Degree, type Key, type Timbre } from '@tonic/engine';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { audio } from '../lib/audio';
import { degreeName } from '../lib/degree';
import { getNotation, type Notation } from '../lib/notation';

const BLACK = new Set([1, 3, 6, 8, 10]);
const C_MAJOR: Key = { tonic: 0, mode: 'major' };
const glyphs = (s: string) => s.replace('#', '♯').replace('b', '♭');
/** A key's name with no key context: black keys with both spellings ("C♯ / D♭", "do♯ / re♭"). */
export const pitchName = (m: number, style: Notation) =>
  BLACK.has(m % 12)
    ? `${glyphs(noteName(m, { tonic: 7, mode: 'major' }, style))} / ${glyphs(noteName(m, { tonic: 5, mode: 'major' }, style))}`
    : noteName(m, C_MAJOR, style);
// Scientific pitch (60 = C4), for the accessible name only.
const withOctave = (name: string, m: number) => name.replace(/^([A-Za-z]+[♯♭]?)/, `$1${Math.floor(m / 12) - 1}`);

/**
 * An on-screen piano, C3–B4 by default. Keys are buttons (arrows move focus, Enter/Space press); with `playOnPress`
 * the note sounds on pointerdown, straight from the handler, then `onKey` runs. `lit` keys take their degree colour,
 * else the accent (a tint on white, an outline on black); `marked` gets a dot. Without `keyRef`, black keys are named with both spellings.
 */
export function Keyboard({
  from = 48,
  to = 71,
  labels,
  blackNames = false,
  keyRef,
  tonicMidi,
  lit = [],
  marked,
  scrollTo,
  onKey,
  playOnPress,
  timbre = 'piano',
  interactive = true,
  label,
}: {
  from?: number;
  to?: number;
  /** 'tonic': only home is labelled ("1"; needs `keyRef` and `tonicMidi`). */
  labels: 'none' | 'names' | 'degrees' | 'tonic';
  /** With 'names': the black keys show their names too, both spellings stacked. */
  blackNames?: boolean;
  keyRef?: Key;
  tonicMidi?: number;
  lit?: number[];
  marked?: number;
  /** Brought into view on a narrow screen (default: the marked key). */
  scrollTo?: number;
  onKey?: (midi: number) => void;
  playOnPress?: boolean;
  timbre?: Timbre;
  /** false: a picture to read (keys disabled, named only white, black or marked), so naming the marked key stays the question. */
  interactive?: boolean;
  /** The keys' group name (default "Keyboard"), when a page has more than one. */
  label?: string;
}) {
  const { t } = useLingui();
  const style = getNotation();
  const midis = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const whites = midis.filter((m) => !BLACK.has(m % 12));
  const [focus, setFocus] = useState(from);
  const refs = useRef(new Map<number, HTMLButtonElement>());
  const scroller = useRef<HTMLDivElement>(null);
  // On a narrow screen the keyboard scrolls: centre the marked key in its own scroller. Never scrollIntoView, which
  // also scrolls every scrollable ancestor (the player overlay went sideways).
  const into = scrollTo ?? marked;
  useEffect(() => {
    const el = into === undefined ? undefined : refs.current.get(into);
    const box = scroller.current;
    if (el && box) box.scrollLeft = el.offsetLeft + el.offsetWidth / 2 - box.clientWidth / 2;
  }, [into]);
  // Keys cut off at an edge fade out there, so a keyboard wider than the screen shows it scrolls.
  const [fadeLeft, setFadeLeft] = useState(false);
  const [fadeRight, setFadeRight] = useState(false);
  const edges = () => {
    const box = scroller.current;
    if (!box) return;
    setFadeLeft(box.scrollLeft > 1);
    setFadeRight(box.scrollLeft + box.clientWidth < box.scrollWidth - 1);
  };
  useEffect(() => {
    edges();
    const box = scroller.current;
    if (typeof ResizeObserver === 'undefined' || !box) return;
    const watch = new ResizeObserver(edges);
    watch.observe(box);
    return () => watch.disconnect();
  }, [from, to]);

  const nameOf = (m: number) => (keyRef ? glyphs(noteName(m, keyRef, style)) : pitchName(m, style));
  const degreeOf = (m: number) => {
    if (!keyRef || tonicMidi === undefined) return undefined;
    // The key's own scale: in minor the ♭3 key is degree 3.
    const i = MODE_OFFSETS[keyRef.mode].indexOf((((m - tonicMidi) % 12) + 12) % 12);
    return i < 0 ? undefined : (String(i + 1) as Degree);
  };

  // Where a key sits among the black-key groups, as a sighted learner finds it: its position, never its name.
  const where = (m: number) =>
    [
      t`white, just left of the two black keys`,
      t`the first of the two black keys`,
      t`white, between the two black keys`,
      t`the second of the two black keys`,
      t`white, just right of the two black keys`,
      t`white, just left of the three black keys`,
      t`the first of the three black keys`,
      t`white, between the first and second of the three black keys`,
      t`the middle one of the three black keys`,
      t`white, between the second and third of the three black keys`,
      t`the last of the three black keys`,
      t`white, just right of the three black keys`,
    ][m % 12]!;

  // Each pressed key is outlined while its note sounds (playNow's length), several at once (chords), and a phone that
  // can vibrates briefly.
  const [sounding, setSounding] = useState<readonly number[]>([]);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const all = timers.current;
    return () => all.forEach((t) => clearTimeout(t));
  }, []);
  const press = (m: number) => {
    if (playOnPress) audio.playNow(m, timbre);
    setSounding((s) => (s.includes(m) ? s : [...s, m]));
    clearTimeout(timers.current.get(m));
    timers.current.set(
      m,
      setTimeout(() => {
        timers.current.delete(m);
        setSounding((s) => s.filter((k) => k !== m));
      }, NOW_DURATION * 1000),
    );
    navigator.vibrate?.(10);
    onKey?.(m);
  };
  const move = (m: number) => {
    if (m < from || m > to) return;
    setFocus(m);
    refs.current.get(m)?.focus();
  };

  const key = (m: number, black: boolean) => {
    const d = degreeOf(m);
    const isLit = lit.includes(m);
    const isSounding = sounding.includes(m);
    const name = nameOf(m)
      .split(' / ')
      .map((n) => withOctave(n, m))
      .join(' / ');
    const spoken = d && degreeName(keyRef!.mode, d);
    const label = (labels === 'degrees' || (labels === 'tonic' && d === '1')) && spoken ? t`${name}, degree ${spoken}` : name;
    const wi = whites.filter((w) => w < m).length; // white keys to the left
    return (
      <button
        key={m}
        ref={(el) => {
          if (el) refs.current.set(m, el);
          else refs.current.delete(m);
        }}
        type="button"
        aria-label={!interactive ? (marked === m ? t`Marked key: ${where(m)}` : black ? t`Black key` : t`White key`) : marked === m ? t`${label} (marked)` : label}
        disabled={!interactive}
        aria-disabled={(!onKey && !playOnPress) || undefined}
        aria-current={isLit || undefined}
        tabIndex={Math.min(Math.max(focus, from), to) === m ? 0 : -1}
        onFocus={() => setFocus(m)}
        onPointerDown={(e) => e.button === 0 && press(m)}
        // Keyboard activation only (detail 0); pointer presses already fired on pointerdown.
        onClick={(e) => e.detail === 0 && press(m)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') move(m + 1);
          else if (e.key === 'ArrowLeft') move(m - 1);
          else if (e.key === 'Home') move(from);
          else if (e.key === 'End') move(to);
          else return;
          e.preventDefault();
        }}
        data-lit={isLit || undefined}
        data-sounding={isSounding || undefined}
        className={`flex flex-col items-center justify-end gap-1 pb-2 text-xs font-medium select-none focus-visible:outline-3 focus-visible:-outline-offset-5 ${
          black
            ? 'absolute top-0 z-10 h-3/5 rounded-b-md bg-key-black text-key-white focus-visible:outline-key-white'
            : 'relative h-full min-w-10 flex-1 rounded-b-lg bg-key-white text-key-black ring-1 ring-black/15 focus-visible:outline-key-black'
        } ${(isSounding || (isLit && !d)) && black ? 'ring-4 ring-accent ring-offset-2 ring-offset-bg' : ''} ${isLit && d ? 'text-on-degree' : ''}`}
        style={{
          touchAction: 'manipulation',
          ...(black ? { left: `calc(${(wi / whites.length) * 100}% - 0.9rem)`, width: '1.8rem' } : {}),
          // Lit: its degree's colour, else a white key tinted in the accent and a black key outlined in it (a black
          // outline read as a mistake; a tint on black would vanish in the light theme's dark accent).
          ...(isLit && d
            ? { backgroundColor: `var(--degree-${d})` }
            : isLit && !black
              ? { backgroundColor: 'color-mix(in srgb, var(--color-accent) 60%, var(--color-key-white))' }
              : {}),
        }}
      >
        {/* A sounding white key's outline frames only the part below the black keys, so it never turns L-shaped. */}
        {isSounding && !black && <span aria-hidden className="pointer-events-none absolute inset-x-1 top-[62%] bottom-1 rounded-md ring-4 ring-key-accent" />}
        {marked === m && <span aria-hidden className="size-2 rounded-full bg-current" />}
        {labels === 'names' && !black && <span aria-hidden>{nameOf(m)}</span>}
        {labels === 'names' && black && blackNames && (
          <span aria-hidden className="flex flex-col items-center text-[0.65rem] leading-tight">
            {nameOf(m)
              .split(' / ')
              .map((n) => (
                <span key={n}>{n}</span>
              ))}
          </span>
        )}
        {(labels === 'degrees' || (labels === 'tonic' && d === '1')) && d && <span aria-hidden>{degreeLabel(keyRef!, d)}</span>}
      </button>
    );
  };

  // A chevron in a plain chip at an edge with keys cut off (not a mask: a fade over a black key looked like a glitch).
  // A tap on it scrolls that way; out of the tab order and hidden from assistive tech, as arrows already move along keys,
  // and it never takes focus from a key. Small, below the black keys and above the white keys' names.
  const chevron = (side: 'left' | 'right') => (
    <button
      type="button"
      aria-hidden
      tabIndex={-1}
      data-edge={side}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() =>
        scroller.current?.scrollBy({
          left: (side === 'left' ? -0.6 : 0.6) * scroller.current.clientWidth,
          behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
        })
      }
      className={`absolute top-[62%] z-10 grid size-6 place-items-center rounded-full bg-surface text-fg shadow-md ring-1 ring-line ${side === 'left' ? 'left-1' : 'right-1'}`}
    >
      {side === 'left' ? <ChevronLeft className="size-3.5" /> : <ChevronRight className="size-3.5" />}
    </button>
  );
  return (
    // isolate: the black keys' z-index stays inside, so keys never paint over (or catch taps meant for) the tab bar.
    // contain-inline-size: its width comes from the parent, never from the keys, so it scrolls instead of widening a grid.
    <div className="relative isolate w-full contain-inline-size">
      {fadeLeft && chevron('left')}
      {fadeRight && chevron('right')}
      <div
        ref={scroller}
        onScroll={edges}
        // Read-only keys take no focus, so a piano that scrolls is a tab stop itself (a playable one scrolls by its keys).
        tabIndex={!interactive && (fadeLeft || fadeRight) ? 0 : undefined}
        data-fade={[fadeLeft && 'left', fadeRight && 'right'].filter(Boolean).join(' ') || undefined}
        className="isolate w-full overflow-x-auto contain-inline-size"
      >
        {/* Each white key at least 2.5rem (min-w-10): one octave fits a phone; two (C3–B4) scroll there, from the marked key. */}
        <div role="group" aria-label={label ?? t`Keyboard`} className="relative flex h-32 sm:h-40 sm:[@media(max-height:600px)]:h-32" style={{ minWidth: `${whites.length * 2.5}rem` }}>
          {midis.map((m) => key(m, BLACK.has(m % 12)))}
        </div>
      </div>
    </div>
  );
}
