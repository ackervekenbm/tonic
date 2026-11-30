// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { useLingui } from '@lingui/react/macro';
import { degreeLabel, type Degree, type Mode } from '@tonic/engine';
import { octaveName } from '../lib/degree';

// xs: 26 px on a phone or a short screen (nine across an iPhone SE, dictation's feedback), 36 px from sm up.
const sizes = { xs: 'size-[1.625rem] text-sm rounded-lg sm:size-9 sm:text-base sm:rounded-xl [@media(max-height:600px)]:size-[1.625rem] [@media(max-height:600px)]:rounded-lg [@media(max-height:600px)]:text-sm', sm: 'size-7 text-sm rounded-lg', md: 'size-10 text-lg rounded-xl', lg: 'size-16 text-3xl rounded-2xl' };
// The octave dot's place [low, high] per size, clear of the number.
const dots = { xs: ['bottom-px', 'top-px'], sm: ['bottom-px', 'top-px'], md: ['bottom-1', 'top-1'], lg: ['bottom-2', 'top-2'] };

/**
 * A scale degree: its fixed colour by number, always with the number and the mode's flat (colour is never the only signal).
 * `octave`: −1 puts a dot under the number (a note below home, "low 5"), 1 over it (above home's octave, "high 1").
 */
export function DegreeBadge({ degree, size = 'md', mode = 'major', octave = 0 }: { degree: 1 | 2 | 3 | 4 | 5 | 6 | 7; size?: keyof typeof sizes; mode?: Mode; octave?: number }) {
  const { t } = useLingui();
  const d = String(degree) as Degree;
  const name = octaveName(mode, d, octave);
  return (
    <span
      role="img"
      aria-label={t`Degree ${name}`}
      className={`relative inline-grid shrink-0 place-items-center font-semibold tabular-nums leading-none text-on-degree ${sizes[size]}`}
      style={{ backgroundColor: `var(--degree-${degree})` }}
    >
      {degreeLabel(mode, d)}
      {octave !== 0 && <span className={`absolute left-1/2 size-1 -translate-x-1/2 rounded-full bg-current ${dots[size][octave < 0 ? 0 : 1]}`} />}
    </span>
  );
}
