// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { Trans } from '@lingui/react/macro';
import { cadence, type NoteEvent } from '@tonic/engine';
import { useEffect, useRef, useState } from 'react';
import { audio } from '../lib/audio';
import { getTapOffset } from '../lib/tapOffset';
import { TapCalibration } from './TapCalibration';

// The cadence's last chord is the tonic chord: C major here, rebased to start now.
const CHORD: NoteEvent[] = cadence({ tonic: 0, mode: 'major' }, 60)
  .slice(-4)
  .map((e) => ({ ...e, time: 0, duration: 1.2 }));
const btn =
  'h-11 rounded-full px-5 font-medium ring-1 ring-line focus-visible:outline-2 focus-visible:outline-ring';

export function AudioCheck({ onDone }: { onDone: () => void }) {
  const [no, setNo] = useState(false);
  // After "Yes": offer the optional tap calibration, unless this device has one.
  const [calibrate, setCalibrate] = useState(false);
  const [calibrated, setCalibrated] = useState(false);
  const heard = () => (getTapOffset() === null ? setCalibrate(true) : onDone());
  const heading = useRef<HTMLHeadingElement>(null);
  const tips = useRef<HTMLUListElement>(null);
  const handle = useRef<{ stop(): void } | null>(null);
  // Replays cut off the previous chord; unmounting stops it so it never rings into the first question.
  const play = () => {
    handle.current?.stop();
    handle.current = audio.play(CHORD, 'piano');
  };
  useEffect(() => {
    heading.current?.focus();
    play(); // the gate's tap already unlocked audio
    return () => handle.current?.stop();
  }, []);
  useEffect(() => {
    if (calibrate) heading.current?.focus();
  }, [calibrate]);
  // The focused "No, nothing" button disappears: move focus to the tips.
  useEffect(() => {
    if (no) tips.current?.focus();
  }, [no]);
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1); // iPadOS poses as a Mac
  if (calibrate)
    return (
      <div className="flex min-h-[50vh] w-full flex-col justify-center gap-4 rounded-2xl bg-surface p-8 text-lg">
        <h2 ref={heading} tabIndex={-1} className="text-xl font-semibold outline-none">
          <Trans>Calibrate taps — needed for rhythm lessons, 20 seconds</Trans>
        </h2>
        <TapCalibration onDone={() => setCalibrated(true)} />
        <div>
          <button type="button" className={`${btn} bg-raised`} onClick={onDone}>
            {calibrated ? <Trans>Continue</Trans> : <Trans>Skip for now</Trans>}
          </button>
        </div>
      </div>
    );
  return (
    <div className="flex min-h-[50vh] w-full flex-col justify-center gap-4 rounded-2xl bg-surface p-8 text-lg">
      <h2 ref={heading} tabIndex={-1} className="text-xl font-semibold outline-none">
        <Trans>Did you hear a chord?</Trans>
      </h2>
      {no && (
        <ul ref={tips} tabIndex={-1} className="list-disc space-y-1 pl-5 outline-none">
          <li><Trans>Turn the volume up.</Trans></li>
          {ios && (
            <li><Trans>Turn Silent mode off — or use headphones.</Trans></li>
          )}
          <li><Trans>Headphones help you hear small differences.</Trans></li>
        </ul>
      )}
      <div className="flex flex-wrap gap-3">
        <button type="button" className={`${btn} bg-accent text-on-accent`} onClick={heard}>
          {no ? <Trans>Yes, I hear it now</Trans> : <Trans>Yes</Trans>}
        </button>
        {!no && (
          <button type="button" className={`${btn} bg-raised`} onClick={() => setNo(true)}>
            <Trans>No, nothing</Trans>
          </button>
        )}
        <button type="button" className={`${btn} bg-raised`} onClick={play}>
          <Trans>Play again</Trans>
        </button>
      </div>
    </div>
  );
}
