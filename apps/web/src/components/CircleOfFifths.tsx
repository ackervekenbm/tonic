// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { plural, t } from '@lingui/core/macro';
import { fifthsOrder, KEY_SPELLING, keySignature, MINOR_SPELLING, noteName, type Key, type PitchClass } from '@tonic/engine';
import { getNotation } from '../lib/notation';

const tonicOf = (spelling: string, mode: 'major' | 'minor' = 'major') =>
  Number(Object.entries(mode === 'minor' ? MINOR_SPELLING : KEY_SPELLING).find(([, n]) => n === spelling)![0]) as PitchClass;
const label = (midi: number, key: Key) => noteName(midi, key, getNotation()).replace('#', '♯').replace(/(?<=.)b/, '♭');

/** A key spelling ('Ab'; minor: `MINOR_SPELLING`, 'G#') as the learner reads it: "A♭", or "la♭" in fixed-do. */
export const keyLabel = (spelling: string, mode: 'major' | 'minor' = 'major') => {
  const tonic = tonicOf(spelling, mode);
  return label(60 + tonic, { tonic, mode });
};
/** A minor key's relative major, spelled from the minor scale's ♭3 (E♭ minor: G♭, the six flats it shares). */
export const relativeMajorLabel = (minor: string) => {
  const tonic = tonicOf(minor, 'minor');
  return label(63 + tonic, { tonic, mode: 'minor' });
};

/** "3 sharps", "1 flat", "No sharps or flats". */
export const signatureText = ({ sharps, flats }: { sharps: number; flats: number }) =>
  sharps ? plural(sharps, { one: '# sharp', other: '# sharps' }) : flats ? plural(flats, { one: '# flat', other: '# flats' }) : t`No sharps or flats`;

const SIZE = 320;
const C = SIZE / 2;

/** The twelve major keys around the circle of fifths, each with its sharps or flats; `highlight` marks one key (a spelling). */
export function CircleOfFifths({ highlight }: { highlight?: string }) {
  const keys = fifthsOrder.map((k) => ({ k, label: keyLabel(k), sig: keySignature({ tonic: tonicOf(k), mode: 'major' }) }));
  const summary = keys.map(({ label, sig }) => `${label}: ${signatureText(sig)}`).join('; ');
  return (
    <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={t`Circle of fifths. ${summary}.`} className="w-full max-w-80">
      <circle cx={C} cy={C} r={118} fill="none" className="stroke-line" strokeWidth={2} />
      {keys.map(({ k, label, sig }, i) => {
        const a = (i / 12) * 2 * Math.PI;
        const x = C + 118 * Math.sin(a), y = C - 118 * Math.cos(a);
        const on = k === highlight;
        return (
          <g key={k} data-key={k}>
            <circle cx={x} cy={y} r={26} className={on ? 'fill-accent' : 'fill-raised stroke-line'} strokeWidth={1.5} />
            <text x={x} y={y - 2} textAnchor="middle" className={`text-[15px] font-semibold ${on ? 'fill-on-accent' : 'fill-fg'}`}>
              {label}
            </text>
            <text x={x} y={y + 13} textAnchor="middle" className={`text-[11px] ${on ? 'fill-on-accent' : 'fill-muted'}`}>
              {sig.sharps ? `${sig.sharps}♯` : sig.flats ? `${sig.flats}♭` : '0'}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
