import { useLingui } from '@lingui/react/macro';

const R = 26;
const C = 2 * Math.PI * R;

/** Fraction of a lesson's skills mastered, with recent accuracy in the middle. */
export function MasteryRing({ mastered, total, accuracy }: { mastered: number; total: number; accuracy: number | null }) {
  const { t } = useLingui();
  return (
    <div role="img" aria-label={t`${mastered} of ${total} skills mastered`} className="relative size-16 shrink-0">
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
      <span aria-hidden className="absolute inset-0 grid place-items-center text-sm font-semibold tabular-nums">
        {accuracy === null ? '–' : `${Math.round(accuracy * 100)}%`}
      </span>
    </div>
  );
}
