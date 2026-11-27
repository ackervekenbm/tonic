import { Trans } from '@lingui/react/macro';
import { cadence, type NoteEvent } from '@tonic/engine';
import { useEffect, useRef, useState } from 'react';
import { audio } from '../lib/audio';

// The cadence's last chord is the tonic chord: C major here, rebased to start now.
const CHORD: NoteEvent[] = cadence({ tonic: 0, mode: 'major' }, 60)
  .slice(-4)
  .map((e) => ({ ...e, time: 0, duration: 1.2 }));
const play = () => void audio.play(CHORD, 'piano');
const btn =
  'h-11 rounded-full px-5 font-medium ring-1 ring-line focus-visible:outline-2 focus-visible:outline-ring';

export function AudioCheck({ onDone }: { onDone: () => void }) {
  const [no, setNo] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
    play(); // the gate's tap already unlocked audio
  }, []);
  const ios = /iPhone|iPad/.test(navigator.userAgent);
  return (
    <div className="flex min-h-[50vh] w-full flex-col justify-center gap-4 rounded-2xl bg-surface p-8 text-lg">
      <h2 ref={heading} tabIndex={-1} className="text-xl font-semibold outline-none">
        <Trans>Did you hear a chord?</Trans>
      </h2>
      {no && (
        <ul className="list-disc space-y-1 pl-5">
          <li><Trans>Turn the volume up.</Trans></li>
          {ios && (
            <li><Trans>Flip the silent switch off — or use headphones.</Trans></li>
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
