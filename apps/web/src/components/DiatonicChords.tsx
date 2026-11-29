// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { t } from '@lingui/core/macro';
import { noteName, ROMAN_QUALITY, romanLabel, triad, type Key, type Roman } from '@tonic/engine';
import { audio } from '../lib/audio';
import { getNotation } from '../lib/notation';
import { Keyboard } from './Keyboard';

const C_MAJOR: Key = { tonic: 0, mode: 'major' };
const ROMANS: Roman[] = ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'];
// C3 to C4, as the major-scale figure.
const SCALE = [48, 50, 52, 53, 55, 57, 59, 60];

/** The chords of C major: the scale on a keyboard, then one button per degree's chord (numeral, root, quality) that plays it. */
export function DiatonicChords() {
  const quality = { major: t`major`, minor: t`minor`, diminished: t`diminished`, augmented: t`augmented` };
  const chords = ROMANS.map((r, i) => {
    const [, root] = triad(C_MAJOR, r, 60);
    return { r, n: i + 1, label: romanLabel(r), root: noteName(root!, C_MAJOR, getNotation()), quality: quality[ROMAN_QUALITY[r]] };
  });
  const list = chords.map((c) => `${c.label} ${c.root} ${c.quality}`).join(', ');
  // Screen readers say numerals badly ("vii°"), so they hear the degree number instead: "chord 7, B diminished".
  const spoken = chords.map(({ n, root, quality }) => t`chord ${n}, ${root} ${quality}`).join('; ');
  return (
    <figure aria-labelledby="diatonic-chords" className="grid justify-items-start gap-3">
      <Keyboard labels="names" playOnPress lit={SCALE} />
      <ol className="flex flex-wrap gap-2">
        {chords.map(({ r, n, label, root, quality }) => (
          <li key={r}>
            <button
              type="button"
              aria-label={t`Play chord ${n}: ${root} ${quality}`}
              onClick={() => audio.play(triad(C_MAJOR, r, 60).map((midi) => ({ midi, time: 0, duration: 1.2, velocity: 0.8 })), 'piano')}
              className="grid min-w-16 justify-items-center rounded-xl bg-raised px-3 py-2 ring-1 ring-line hover:bg-line"
            >
              <span className="text-lg font-semibold">{label}</span>
              <span className="text-xs text-muted">
                {root} {quality}
              </span>
            </button>
          </li>
        ))}
      </ol>
      <figcaption className="text-sm text-muted">
        <span aria-hidden>{t`The chords of C major, one on each degree of the scale: ${list}. Capital numerals are major, small ones minor, ° diminished.`}</span>
        <span id="diatonic-chords" className="sr-only">
          {t`The chords of C major, one on each degree of the scale: ${spoken}.`}
        </span>
      </figcaption>
    </figure>
  );
}
