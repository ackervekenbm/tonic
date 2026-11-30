// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { useLingui } from '@lingui/react/macro';
import { Fragment } from 'react';

/**
 * Text that may hold ♭3, ♭6 or ♭7: each shows as the glyph and is read "flat 3" (screen readers may skip or misname ♭).
 * A degree marked low or high (`OCTAVE_MARK`, dictation's "it was …") shows a dot under or over it and is read "low 5", "high 1".
 */
export function Spoken({ text }: { text: string }) {
  const { t } = useLingui();
  return text.split(/(♭?[1-7][\u0323\u0307]|♭[1-7])/).map((part, i) => {
    if (i % 2 === 0) return <Fragment key={i}>{part}</Fragment>;
    const label = part.replace(/[\u0323\u0307]/, '');
    const d = label.replace('♭', '');
    const name = label.startsWith('♭') ? t`flat ${d}` : d;
    const low = part.endsWith('\u0323'), high = part.endsWith('\u0307');
    return (
      <Fragment key={i}>
        <span aria-hidden className={low || high ? 'relative inline-block' : undefined}>
          {label}
          {(low || high) && <span className={`absolute left-1/2 size-[0.2em] -translate-x-1/2 rounded-full bg-current ${low ? '-bottom-[0.15em]' : '-top-[0.1em]'}`} />}
        </span>
        <span className="sr-only">{low ? t`low ${name}` : high ? t`high ${name}` : name}</span>
      </Fragment>
    );
  });
}
