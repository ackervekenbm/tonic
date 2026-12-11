// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { Trans, useLingui } from '@lingui/react/macro';
import { beatGrid, KIND_REGISTRY, scoreTake, takeLean, type TapBeatQuestion } from '@tonic/engine';
import { RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { TapCalibration } from '../../components/TapCalibration';
import { audio } from '../../lib/audio';
import { useTapOffset } from '../../lib/tapOffset';
import { COACH, type AnswerProps } from '../registry';

const TAIL = 0.6; // s after the groove before scoring, so a late last tap still counts
const BEATS = 4;
const link = 'inline-flex h-11 items-center px-2 font-medium text-fg underline underline-offset-2';
const pill =
  'inline-flex h-11 items-center gap-2 rounded-full bg-raised px-5 font-medium ring-1 ring-line transition-transform duration-[var(--dur-fast)] hover:bg-line active:scale-95 focus-visible:outline-2 focus-visible:outline-ring';

/** A fresh take for each question: the player keeps one answer component across questions of a kind. */
export function TapAnswer(props: AnswerProps) {
  return <Take key={`${props.q.templateId}:${props.q.seed}`} {...props} />;
}

/**
 * Calibrate first on a new device. Start plays the groove (bar 1 a count-in of clicks, its count shown); taps on the big
 * area or Space are collected on the audio clock, and after the groove the take is answered once, scored with the offset.
 * Replay starts the take over, taps cleared. On the result, Practise again runs a practice take of the same groove: shown
 * here (would it pass?), never answered, so the question keeps its one answer (the first take).
 */
function Take({ q: question, phase, onAnswer, practice }: AnswerProps) {
  const q = question as TapBeatQuestion;
  const { i18n } = useLingui();
  const offset = useTapOffset();
  // The last take's steady lean past the scoring window (ms, late positive): coached here, with Recalibrate.
  const [lean, setLean] = useState<number | null>(null);
  // Recalibrating in place: closed, open (the calibration shown), or done (calibrated again just now).
  const [recal, setRecal] = useState<'closed' | 'open' | 'done'>('closed');
  // The last practice take's answer, after the result.
  const [retake, setRetake] = useState<string | null>(null);
  // null: no take running; 0: started, before the first beat; then the beat heard last (1-based).
  const [beat, setBeat] = useState<number | null>(null);
  const taps = useRef<number[]>([]);
  const cleanup = useRef<() => void>(() => {});
  const tapButton = useRef<HTMLButtonElement>(null);
  const again = useRef<HTMLButtonElement>(null);
  const answer = useRef(onAnswer);
  answer.current = onAnswer;
  const running = beat !== null;
  useEffect(() => () => cleanup.current(), []);
  // Sound lost mid-take (the player goes back to listening): drop the take and its scheduled groove.
  useEffect(() => {
    if (phase === 'answering') return;
    cleanup.current();
    setBeat(null);
  }, [phase]);
  // The focused control unmounts at each switch: the tap area while running, then Practise again after a practice take.
  useEffect(() => {
    if (running) tapButton.current?.focus();
    else if (retake) again.current?.focus();
  }, [running, retake]);

  const start = () => {
    const scored = phase === 'answering';
    if ((!scored && phase !== 'feedback') || offset === null) return;
    cleanup.current();
    setRetake(null);
    setLean(null);
    setRecal('closed');
    taps.current = [];
    const handle = audio.play(q.groove, q.timbre);
    // The light follows the audio clock, shifted to when the beat is heard; timers only wake it up.
    const heard = audio.outputLatency();
    const delay = (t: number) => Math.max(0, (t - audio.currentTime()) * 1000);
    const beats = beatGrid(q.bpm, q.params.bars, BEATS).map((t) => handle.startsAt + t);
    const end = handle.startsAt + (q.params.bars * BEATS * 60) / q.bpm;
    const timers = beats.map((t, i) => setTimeout(() => setBeat(i + 1), delay(t + heard)));
    timers.push(
      setTimeout(() => {
        const take = scoreTake(q, taps.current, handle.startsAt, offset);
        setLean(takeLean(q, taps.current, handle.startsAt, offset));
        cleanup.current();
        setBeat(null);
        if (scored) answer.current(take);
        else setRetake(take);
      }, delay(end + TAIL + heard)),
    );
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' && e.key !== ' ') return;
      // Space on another control (Replay, Play tonic) keeps its own meaning.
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
    setBeat(0);
    tapButton.current?.focus(); // after Replay: Space taps again, rather than replaying
  };

  if (offset === null)
    return (
      <div className="grid gap-3 rounded-2xl bg-surface p-4 text-left ring-1 ring-line">
        <p className="font-medium">
          <Trans>First, calibrate your taps for this device.</Trans>
        </p>
        <TapCalibration />
      </div>
    );

  if (phase === 'listening') return <div />;
  const countIn = !!beat && beat <= BEATS;
  const inBar = beat ? ((beat - 1) % BEATS) + 1 : 0;
  const take = running ? (
    <div className="grid w-full gap-4">
      <button
        ref={tapButton}
        type="button"
        onPointerDown={(e) => taps.current.push(audio.audioTimeAt(e.timeStamp))}
        className="flex h-40 w-full touch-manipulation items-center justify-center gap-4 rounded-2xl bg-raised text-xl font-semibold ring-1 ring-line select-none focus-visible:outline-2 focus-visible:outline-ring"
      >
        <span key={beat} aria-hidden className={`size-6 rounded-full motion-reduce:hidden ${countIn ? 'bg-line' : 'bg-accent'} ${beat ? 'animate-beat' : ''}`} />
        <Trans>Tap</Trans>
      </button>
      {/* The count, also for reduced motion: 1 to 4, the beat heard now in full colour. */}
      <p aria-hidden className="flex items-center justify-center gap-3 text-xl font-semibold tabular-nums">
        {countIn && (
          <span className="text-base font-normal text-muted">
            <Trans>Count-in</Trans>
          </span>
        )}
        {[1, 2, 3, 4].map((n) => (
          <span key={n} data-on={n === inBar || undefined} className={n === inBar ? '' : 'text-muted'}>
            {n}
          </span>
        ))}
      </p>
      <div className="flex justify-center">
        <button type="button" className={pill} onClick={start}>
          <RotateCcw aria-hidden className="size-4" />
          <Trans>Replay</Trans>
        </button>
      </div>
    </div>
  ) : null;
  const seconds = lean === null ? '' : i18n.number(Math.abs(lean) / 1000, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  // Recalibrate in place: the calibration, then "Calibrated for this device" again.
  const calibration =
    recal === 'open' ? (
      <div className="w-full rounded-2xl bg-surface p-4 text-left ring-1 ring-line">
        <TapCalibration
          onDone={() => {
            setLean(null);
            setRecal('done');
          }}
        />
      </div>
    ) : lean !== null && !running ? (
      <div className="grid justify-items-center gap-1 text-center text-sm text-balance">
        <p>
          {lean > 0 ? (
            <Trans>Your taps were steady but about {seconds} s late. If that's this device's delay, recalibrate.</Trans>
          ) : (
            <Trans>Your taps were steady but about {seconds} s early. If that's off, recalibrate.</Trans>
          )}
        </p>
        <button type="button" className={pill} onClick={() => setRecal('open')}>
          <Trans>Recalibrate</Trans>
        </button>
      </div>
    ) : (
      <p className="flex flex-wrap items-center justify-center gap-x-1 text-sm text-muted">
        <Trans>Calibrated for this device</Trans>
        <button type="button" className={link} onClick={() => setRecal('open')}>
          <Trans>Recalibrate</Trans>
        </button>
      </p>
    );
  if (phase === 'feedback') {
    const said = retake && !running ? COACH['tap-beat'].explain(q, q.answer, retake) : null;
    const passed = !!retake && !!KIND_REGISTRY['tap-beat'].grade(q, retake);
    return (
      // Taps here (a practice take, Practise again) never reach "tap anywhere to continue"; while one runs, nothing does.
      <div className="grid justify-items-center gap-3" data-busy={running || undefined} onPointerDown={(e) => e.stopPropagation()}>
        {take ?? (
          <>
            {(lean !== null || recal !== 'closed') && calibration}
            <button ref={again} type="button" className={pill} onClick={start}>
              <RotateCcw aria-hidden className="size-4" />
              <Trans>Practise again</Trans>
            </button>
            {/* In a practice round nothing counts, so the note below would only repeat the header. */}
            {!practice && (
              <p className="text-center text-sm text-muted text-balance">
                <Trans>Practice takes don't count: your first take is your answer.</Trans>
              </p>
            )}
          </>
        )}
        <p aria-live="polite" className="text-center text-sm text-balance">
          {said && (passed ? <Trans>Practice take: that would pass. {said}.</Trans> : <Trans>Practice take: not a pass yet. {said}.</Trans>)}
        </p>
      </div>
    );
  }
  return (
    take ?? (
      <div className="grid justify-items-center gap-3">
        {calibration}
        {recal !== 'open' && (
          <button type="button" className="h-14 rounded-full bg-accent px-10 text-lg font-semibold text-on-accent focus-visible:outline-2 focus-visible:outline-ring" onClick={start}>
            <Trans>Start</Trans>
          </button>
        )}
      </div>
    )
  );
}
