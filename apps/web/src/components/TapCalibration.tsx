// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { Trans } from '@lingui/react/macro';
import { beatGrid, CALIBRATION, calibrateOffset, type NoteEvent } from '@tonic/engine';
import { useEffect, useRef, useState } from 'react';
import { audio, useAudioState } from '../lib/audio';
import { setTapOffset } from '../lib/tapOffset';

const CLICKS: NoteEvent[] = beatGrid(CALIBRATION.bpm, CALIBRATION.clicks / 4).map((time) => ({ midi: 0, time, duration: 0.03, velocity: 1 }));
const TAIL = 0.6; // s after the last click before scoring, so a late last tap still counts
const btn =
  'h-11 rounded-full px-5 font-medium ring-1 ring-line focus-visible:outline-2 focus-visible:outline-ring';

type Phase = { at: 'idle' } | { at: 'running'; beat: number } | { at: 'done'; offset: number | null };

/** Tap along 12 clicks at 90 bpm; saves this device's tap offset (scored from the 5th click). Start unlocks audio first. */
export function TapCalibration({ onDone }: { onDone?: (offsetMs: number) => void }) {
  const [phase, setPhase] = useState<Phase>({ at: 'idle' });
  const taps = useRef<number[]>([]);
  const cleanup = useRef<() => void>(() => {});
  const tapButton = useRef<HTMLButtonElement>(null);
  const again = useRef<HTMLButtonElement>(null);
  const running = phase.at === 'running';
  const sound = useAudioState();
  const [waiting, setWaiting] = useState(false);
  const [paused, setPaused] = useState(false);
  const gone = useRef(false);
  const tries = useRef(0);
  useEffect(
    () => () => {
      gone.current = true;
      cleanup.current();
    },
    [],
  );
  // The focused control unmounts at each switch: Tap while running, then Try again.
  useEffect(() => {
    if (running) tapButton.current?.focus();
    else if (phase.at === 'done') again.current?.focus();
  }, [running, phase.at]);

  const start = () => {
    cleanup.current();
    taps.current = [];
    const handle = audio.play(CLICKS, 'click');
    const clicks = CLICKS.map((e) => handle.startsAt + e.time);
    const delay = (t: number) => Math.max(0, (t - audio.currentTime()) * 1000);
    // The flash follows the audio clock, shifted to when the click is heard; timers only wake it up.
    const heard = audio.outputLatency();
    const timers = clicks.map((t, i) => setTimeout(() => setPhase({ at: 'running', beat: i + 1 }), delay(t + heard)));
    timers.push(
      setTimeout(() => {
        const offset = calibrateOffset(taps.current, clicks);
        if (offset !== null) {
          setTapOffset(offset);
          onDone?.(offset);
        }
        setPhase({ at: 'done', offset });
      }, delay(clicks.at(-1)! + TAIL + heard)), // a late device (Bluetooth) hears the last click later
    );
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' && e.key !== ' ') return;
      // Space on another control (Skip for now, a field) keeps its own meaning.
      const el = e.target instanceof Element ? e.target : null;
      if (el !== tapButton.current && el?.closest('button, input, textarea, select, [contenteditable]')) return;
      e.preventDefault(); // no page scroll, no button click
      if (!e.repeat) taps.current.push(audio.audioTimeAt(e.timeStamp));
    };
    window.addEventListener('keydown', onKey);
    cleanup.current = () => {
      timers.forEach(clearTimeout);
      handle.stop();
      window.removeEventListener('keydown', onKey);
      cleanup.current = () => {};
    };
    setPhase({ at: 'running', beat: 0 });
  };

  // Sound stopped mid-run (iOS interruption, a suspended context): the clicks went silent, so stop and say so.
  useEffect(() => {
    if (!running || sound === 'ready') return;
    cleanup.current();
    setPhase({ at: 'idle' });
    setPaused(true);
  }, [running, sound]);

  // Start is the tap that unlocks audio, so no sound pill: the clicks are scheduled only once the context runs, which
  // keeps the click times on a running audio clock. unlock() may resolve with the context still interrupted, so the
  // state is checked again; Start stays tappable while loading, since unlock() is safe to call again.
  const begin = () => {
    setPaused(false);
    const id = ++tries.current;
    if (audio.getState() === 'ready') return start();
    setWaiting(true);
    const settle = (ok: boolean) => {
      if (gone.current || id !== tries.current) return;
      setWaiting(false);
      if (ok && audio.getState() === 'ready') start();
      else {
        setPhase({ at: 'idle' }); // one message: the paused one replaces a last result
        setPaused(true);
      }
    };
    audio.unlock().then(
      () => settle(true),
      (err: unknown) => {
        console.error('audio unlock failed', err);
        settle(false);
      },
    );
  };

  const beat = running ? phase.beat : 0;
  const total = CALIBRATION.clicks;
  const ms = phase.at === 'done' ? phase.offset : null;
  return (
    // data-busy while it runs: the player's "tap anywhere to continue" waits (a recalibration in the feedback).
    <div className="grid gap-4" data-busy={running || undefined}>
      {running ? (
        <>
          <button
            ref={tapButton}
            type="button"
            onPointerDown={(e) => taps.current.push(audio.audioTimeAt(e.timeStamp))}
            className="flex h-40 w-full touch-manipulation items-center justify-center gap-4 rounded-2xl bg-raised text-xl font-semibold ring-1 ring-line select-none focus-visible:outline-2 focus-visible:outline-ring"
          >
            <span key={beat} aria-hidden className={`size-6 rounded-full bg-line motion-reduce:hidden ${beat ? 'animate-beat' : ''}`} />
            <Trans>Tap</Trans>
          </button>
          {/* How far along: "3 of 12" (the clicks heard). */}
          <p aria-hidden className="text-center text-muted tabular-nums">
            <Trans>
              {beat} of {total}
            </Trans>
          </p>
        </>
      ) : (
        <p>
          <Trans>Tap along to the click you hear, 12 times — on the tap area or with Space.</Trans>
        </p>
      )}
      <p role="status" aria-live="polite">
        {paused && <Trans>Sound paused — tap Start again</Trans>}
        {phase.at === 'done' &&
          (ms === null ? (
            <Trans>Let's try that again</Trans>
          ) : ms < 0 ? (
            <Trans>Calibrated for this device: your taps land about {-ms} ms before the click.</Trans>
          ) : (
            <Trans>Calibrated for this device: your taps land about {ms} ms after the click.</Trans>
          ))}
      </p>
      {!running && (
        <div>
          <button ref={again} type="button" aria-busy={waiting} className={`${btn} bg-accent text-on-accent`} onClick={begin}>
            {waiting ? <Trans>Loading sounds…</Trans> : phase.at === 'done' ? <Trans>Try again</Trans> : <Trans>Start</Trans>}
          </button>
        </div>
      )}
    </div>
  );
}
