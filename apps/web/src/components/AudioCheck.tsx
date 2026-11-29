// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { Trans } from '@lingui/react/macro';
import { cadence, type NoteEvent } from '@tonic/engine';
import { useEffect, useRef, useState } from 'react';
import { audio } from '../lib/audio';

// The cadence's last chord is the tonic chord: C major here, rebased to start now.
const CHORD: NoteEvent[] = cadence({ tonic: 0, mode: 'major' }, 60)
  .slice(-4)
  .map((e) => ({ ...e, time: 0, duration: 1.2 }));
const btn =
  'h-11 rounded-full px-5 font-medium ring-1 ring-line focus-visible:outline-2 focus-visible:outline-ring';

/** Asked once per device before the first question with sound. Tap calibration is offered only where rhythm needs it (rhythm-beat, TapAnswer). */
export function AudioCheck({ onDone }: { onDone: () => void }) {
  const [no, setNo] = useState(false);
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
  // The focused "No, nothing" button disappears: move focus to the tips.
  useEffect(() => {
    if (no) tips.current?.focus();
  }, [no]);
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1); // iPadOS poses as a Mac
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
        <button type="button" className={`${btn} bg-accent text-on-accent`} onClick={onDone}>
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
