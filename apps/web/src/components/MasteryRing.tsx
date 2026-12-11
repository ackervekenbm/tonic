// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { useLingui } from '@lingui/react/macro';

const R = 26;
const C = 2 * Math.PI * R;

/** A lesson's skills mastered, named (or `label`, for a lesson with none); the ring fills by `progress` (0–1, a lesson's step: see `LessonRing`), else by the share mastered. */
export function MasteryRing({ mastered, total, progress, label }: { mastered: number; total: number; progress?: number; label?: string }) {
  const { t } = useLingui();
  return (
    <div role="img" aria-label={label ?? t`${mastered} of ${total} abilities mastered`} className="size-16 shrink-0">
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
          strokeDashoffset={C * (1 - (progress ?? (total ? mastered / total : 0)))}
        />
      </svg>
    </div>
  );
}
