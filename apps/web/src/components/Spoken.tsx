// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { useLingui } from '@lingui/react/macro';
import { Fragment } from 'react';

/** Text that may hold ♭3, ♭6 or ♭7: each shows as the glyph and is read "flat 3" (screen readers may skip or misname ♭). */
export function Spoken({ text }: { text: string }) {
  const { t } = useLingui();
  return text.split(/(♭[1-7])/).map((part, i) => {
    if (i % 2 === 0) return <Fragment key={i}>{part}</Fragment>;
    const d = part.slice(1);
    return (
      <Fragment key={i}>
        <span aria-hidden>{part}</span>
        <span className="sr-only">{t`flat ${d}`}</span>
      </Fragment>
    );
  });
}
