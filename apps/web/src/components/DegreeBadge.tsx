// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { useLingui } from '@lingui/react/macro';
import { degreeLabel, type Degree, type Mode } from '@tonic/engine';
import { degreeName } from '../lib/degree';

const sizes = { sm: 'size-7 text-sm rounded-lg', md: 'size-10 text-lg rounded-xl', lg: 'size-16 text-3xl rounded-2xl' };

/** A scale degree: its fixed colour by number, always with the number and the mode's flat (colour is never the only signal). */
export function DegreeBadge({ degree, size = 'md', mode = 'major' }: { degree: 1 | 2 | 3 | 4 | 5 | 6 | 7; size?: keyof typeof sizes; mode?: Mode }) {
  const { t } = useLingui();
  const d = String(degree) as Degree;
  const name = degreeName(mode, d);
  return (
    <span
      role="img"
      aria-label={t`Degree ${name}`}
      className={`inline-grid shrink-0 place-items-center font-semibold tabular-nums leading-none text-on-degree ${sizes[size]}`}
      style={{ backgroundColor: `var(--degree-${degree})` }}
    >
      {degreeLabel(mode, d)}
    </span>
  );
}
