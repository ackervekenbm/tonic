import { useLingui } from '@lingui/react/macro';
import { useMemo, useState, type PointerEvent } from 'react';

const H = 100;
const STEP = 5; // seconds per arrow key
const PAGE = 30; // seconds per PageUp/PageDown

export const formatTime = (sec: number) => {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

// One vertical stroke per column, scaled so the loudest peak fills the height.
function path(peaks: Float32Array): string {
  let top = 0;
  for (const v of peaks) top = Math.max(top, Math.abs(v));
  const k = top > 0 ? H / 2 / top : 0;
  let d = '';
  for (let c = 0; c < peaks.length / 2; c++) {
    const lo = H / 2 - peaks[c * 2 + 1]! * k;
    const hi = H / 2 - peaks[c * 2]! * k;
    d += `M${c + 0.5} ${lo.toFixed(1)}V${Math.max(hi, lo + 0.5).toFixed(1)}`;
  }
  return d;
}

/**
 * The song's waveform as a seek slider: drag or tap to move the playhead, arrows ±5 s, PageUp/PageDown ±30 s, Home/End.
 * SVG rather than canvas, so it follows the theme colours without a redraw.
 */
export function Waveform({
  peaks,
  durationSec,
  position,
  onSeek,
}: {
  peaks: Float32Array;
  durationSec: number;
  position: number;
  onSeek: (sec: number) => void;
}) {
  const { t } = useLingui();
  const d = useMemo(() => path(peaks), [peaks]);
  const [drag, setDrag] = useState<number | null>(null); // the playhead while dragging; seeks on release
  const shown = drag ?? position;
  const at = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return Math.min(1, Math.max(0, (e.clientX - r.left) / (r.width || 1))) * durationSec;
  };
  const keys: Record<string, number> = { ArrowLeft: shown - STEP, ArrowDown: shown - STEP, ArrowRight: shown + STEP, ArrowUp: shown + STEP, PageDown: shown - PAGE, PageUp: shown + PAGE, Home: 0, End: durationSec };
  const now = formatTime(shown);
  const total = formatTime(durationSec);
  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={t`Waveform`}
      aria-valuemin={0}
      aria-valuemax={Math.round(durationSec)}
      aria-valuenow={Math.round(shown)}
      aria-valuetext={t`${now} of ${total}`}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture?.(e.pointerId);
        setDrag(at(e));
      }}
      onPointerMove={(e) => drag !== null && setDrag(at(e))}
      onPointerUp={(e) => {
        if (drag === null) return;
        setDrag(null);
        onSeek(at(e));
      }}
      onPointerCancel={() => setDrag(null)}
      onKeyDown={(e) => {
        const to = keys[e.key];
        if (to === undefined) return;
        e.preventDefault();
        onSeek(Math.min(durationSec, Math.max(0, to)));
      }}
      className="relative h-28 w-full cursor-pointer touch-none overflow-hidden rounded-2xl bg-surface ring-1 ring-line focus-visible:outline-2 focus-visible:outline-ring"
    >
      <svg aria-hidden viewBox={`0 0 ${peaks.length / 2} ${H}`} preserveAspectRatio="none" className="size-full text-muted">
        <path d={d} stroke="currentColor" strokeWidth={0.8} />
      </svg>
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{ transform: `translateX(${durationSec > 0 ? (shown / durationSec) * 100 : 0}%)` }}
      >
        <div className="h-full w-0.5 bg-accent" />
      </div>
    </div>
  );
}
