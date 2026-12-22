// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

const R = 26;
const C = 2 * Math.PI * R;

/** A ring filled by `progress` (0–1, a lesson's step: see `LessonRing`), named by `label`. */
export function MasteryRing({ progress, label }: { progress: number; label: string }) {
  return (
    <div role="img" aria-label={label} className="size-16 shrink-0">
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
          strokeDashoffset={C * (1 - progress)}
        />
      </svg>
    </div>
  );
}
