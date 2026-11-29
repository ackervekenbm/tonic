// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { useLingui } from '@lingui/react/macro';
import { degreeLabel, MODE_OFFSETS, noteName, type Degree, type Key, type Timbre } from '@tonic/engine';
import { useEffect, useRef, useState } from 'react';
import { audio } from '../lib/audio';
import { degreeName } from '../lib/degree';
import { getNotation, type Notation } from '../lib/notation';

const BLACK = new Set([1, 3, 6, 8, 10]);
const C_MAJOR: Key = { tonic: 0, mode: 'major' };
const glyphs = (s: string) => s.replace('#', '♯').replace('b', '♭');
// Scientific pitch (60 = C4), for the accessible name only.
/** A key's name with no key context: black keys with both spellings ("C♯ / D♭", "do♯ / re♭"). */
export const pitchName = (m: number, style: Notation) =>
  BLACK.has(m % 12)
    ? `${glyphs(noteName(m, { tonic: 7, mode: 'major' }, style))} / ${glyphs(noteName(m, { tonic: 5, mode: 'major' }, style))}`
    : noteName(m, C_MAJOR, style);
const withOctave = (name: string, m: number) => name.replace(/^([A-Za-z]+[♯♭]?)/, `$1${Math.floor(m / 12) - 1}`);

/**
 * An on-screen piano, C3–B4 by default. Keys are buttons (arrows move focus, Enter/Space press); with `playOnPress`
 * the note sounds on pointerdown, straight from the handler, then `onKey` runs. `lit` keys take their degree colour
 * plus an outline; `marked` gets a dot. Without `keyRef`, black keys are named with both spellings.
 */
export function Keyboard({
  from = 48,
  to = 71,
  labels,
  keyRef,
  tonicMidi,
  lit = [],
  marked,
  scrollTo,
  onKey,
  playOnPress,
  timbre = 'piano',
  interactive = true,
}: {
  from?: number;
  to?: number;
  /** 'tonic': only home is labelled ("1"; needs `keyRef` and `tonicMidi`). */
  labels: 'none' | 'names' | 'degrees' | 'tonic';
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
}) {
  const { t } = useLingui();
  const style = getNotation();
  const midis = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const whites = midis.filter((m) => !BLACK.has(m % 12));
  const [focus, setFocus] = useState(from);
  const refs = useRef(new Map<number, HTMLButtonElement>());
  // On a narrow screen the keyboard scrolls: bring the marked key into view. (jsdom has no scrollIntoView.)
  const into = scrollTo ?? marked;
  useEffect(() => {
    if (into !== undefined) refs.current.get(into)?.scrollIntoView?.({ inline: 'center', block: 'nearest' });
  }, [into]);

  const nameOf = (m: number) => (keyRef ? glyphs(noteName(m, keyRef, style)) : pitchName(m, style));
  const degreeOf = (m: number) => {
    if (!keyRef || tonicMidi === undefined) return undefined;
    // The key's own scale: in minor the ♭3 key is degree 3.
    const i = MODE_OFFSETS[keyRef.mode].indexOf((((m - tonicMidi) % 12) + 12) % 12);
    return i < 0 ? undefined : (String(i + 1) as Degree);
  };

  const press = (m: number) => {
    if (playOnPress) audio.playNow(m, timbre);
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
        aria-label={!interactive ? (marked === m ? t`Marked key` : black ? t`Black key` : t`White key`) : marked === m ? t`${label} (marked)` : label}
        disabled={!interactive}
        aria-current={isLit || undefined}
        tabIndex={Math.min(Math.max(focus, from), to) === m ? 0 : -1}
        onFocus={() => setFocus(m)}
        onPointerDown={(e) => e.button === 0 && press(m)}
        // Keyboard activation only (detail 0); pointer presses already fired on pointerdown.
        onClick={(e) => e.detail === 0 && press(m)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') move(m + 1);
          else if (e.key === 'ArrowLeft') move(m - 1);
          else return;
          e.preventDefault();
        }}
        data-lit={isLit || undefined}
        className={`flex flex-col items-center justify-end gap-1 pb-2 text-xs font-medium select-none ${
          black
            ? 'absolute top-0 z-10 h-3/5 rounded-b-md bg-key-black text-key-white'
            : 'relative h-full min-w-10 flex-1 rounded-b-lg bg-key-white text-key-black ring-1 ring-black/15'
        } ${isLit && black ? 'ring-4 ring-fg ring-offset-2 ring-offset-bg' : ''} ${isLit && d ? 'text-on-degree' : ''}`}
        style={{
          touchAction: 'manipulation',
          ...(black ? { left: `calc(${(wi / whites.length) * 100}% - 0.9rem)`, width: '1.8rem' } : {}),
          ...(isLit && d ? { backgroundColor: `var(--degree-${d})` } : {}),
        }}
      >
        {/* A lit white key's outline frames only the part below the black keys, so it never turns L-shaped. */}
        {isLit && !black && <span aria-hidden className="pointer-events-none absolute inset-x-1 top-[62%] bottom-1 rounded-md ring-4 ring-key-black" />}
        {marked === m && <span aria-hidden className="size-2 rounded-full bg-current" />}
        {labels === 'names' && <span aria-hidden>{black ? '' : nameOf(m)}</span>}
        {(labels === 'degrees' || (labels === 'tonic' && d === '1')) && d && <span aria-hidden>{degreeLabel(keyRef!, d)}</span>}
      </button>
    );
  };

  return (
    // isolate: the black keys' z-index stays inside, so keys never paint over (or catch taps meant for) the tab bar.
    <div className="isolate w-full overflow-x-auto">
      {/* Each white key at least 2.5rem (min-w-10): one octave fits a phone; two (C3–B4) scroll there, from the marked key. */}
      <div role="group" aria-label={t`Keyboard`} className="relative flex h-32 sm:h-40" style={{ minWidth: `${whites.length * 2.5}rem` }}>
        {midis.map((m) => key(m, BLACK.has(m % 12)))}
      </div>
    </div>
  );
}
