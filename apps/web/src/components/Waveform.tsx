// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { useLingui } from '@lingui/react/macro';
import { useMemo, useRef, useState, type PointerEvent } from 'react';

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

export type LoopEdge = 'start' | 'end';

/**
 * The song's waveform as a seek slider: drag or tap to move the playhead, arrows ±5 s, PageUp/PageDown ±30 s, Home/End.
 * SVG rather than canvas, so it follows the theme colours without a redraw. With `loop`, its edges are drawn as
 * handles (each a slider: drag, or arrows ±`loopStep`) and the region between them is shaded; `onLoopChange` gets
 * the wanted time, and the caller snaps or refuses it.
 */
export function Waveform({
  peaks,
  durationSec,
  position,
  onSeek,
  loop,
  onLoopChange,
  loopStep = 1,
}: {
  peaks: Float32Array;
  durationSec: number;
  position: number;
  onSeek: (sec: number) => void;
  loop?: { start?: number; end?: number };
  onLoopChange?: (edge: LoopEdge, sec: number) => void;
  loopStep?: number;
}) {
  const { t } = useLingui();
  const box = useRef<HTMLDivElement>(null);
  const pct = (sec: number) => `${durationSec > 0 ? (sec / durationSec) * 100 : 0}%`;
  const handle = (edge: LoopEdge, sec: number | undefined) => {
    if (sec === undefined) return null;
    const time = formatTime(sec);
    const drag = (e: PointerEvent<HTMLDivElement>) => {
      const r = box.current!.getBoundingClientRect();
      onLoopChange?.(edge, Math.min(1, Math.max(0, (e.clientX - r.left) / (r.width || 1))) * durationSec);
    };
    return (
      <div
        role="slider"
        tabIndex={0}
        aria-label={edge === 'start' ? t`Loop start` : t`Loop end`}
        aria-valuemin={0}
        aria-valuemax={Math.round(durationSec)}
        aria-valuenow={Math.round(sec)}
        aria-valuetext={time}
        onPointerDown={(e) => e.currentTarget.setPointerCapture?.(e.pointerId)}
        onPointerMove={(e) => e.currentTarget.hasPointerCapture?.(e.pointerId) && drag(e)}
        onKeyDown={(e) => {
          const dir = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
          if (!dir) return;
          e.preventDefault();
          onLoopChange?.(edge, Math.min(durationSec, Math.max(0, sec + dir * loopStep)));
        }}
        className="absolute inset-y-0 z-10 flex w-6 -translate-x-1/2 cursor-ew-resize touch-none justify-center rounded focus-visible:outline-2 focus-visible:outline-ring"
        style={{ left: pct(sec) }}
      >
        <div className="h-full w-1 rounded-full bg-fg" />
        <span aria-hidden className="absolute top-1 rounded bg-fg px-1 text-xs font-semibold text-bg">
          {edge === 'start' ? 'A' : 'B'}
        </span>
      </div>
    );
  };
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
    <div ref={box} className="relative">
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
      {loop?.start !== undefined && loop.end !== undefined && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-y-0 rounded-sm bg-accent/20"
          style={{ left: pct(loop.start), width: pct(loop.end - loop.start) }}
        />
      )}
      {handle('start', loop?.start)}
      {handle('end', loop?.end)}
    </div>
  );
}
