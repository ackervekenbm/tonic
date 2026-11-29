// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { useLingui } from '@lingui/react/macro';

const R = 26;
const C = 2 * Math.PI * R;

/** Fraction of a lesson's skills mastered. */
export function MasteryRing({ mastered, total }: { mastered: number; total: number }) {
  const { t } = useLingui();
  return (
    <div role="img" aria-label={t`${mastered} of ${total} skills mastered`} className="size-16 shrink-0">
      <svg viewBox="0 0 64 64" aria-hidden className="size-full -rotate-90">
        <circle cx="32" cy="32" r={R} fill="none" strokeWidth="5" className="stroke-line" />
        <circle
          cx="32"
          cy="32"
          r={R}
          fill="none"
          strokeWidth="5"
          strokeLinecap="round"
          className="stroke-accent transition-[stroke-dashoffset] duration-[var(--dur-slow)] ease-[var(--ease-out)]"
          strokeDasharray={C}
          strokeDashoffset={C * (1 - (total ? mastered / total : 0))}
        />
      </svg>
    </div>
  );
}
