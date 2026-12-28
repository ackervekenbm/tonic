// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { Trans, useLingui } from '@lingui/react/macro';
import type { Drone, PitchClass } from '@tonic/engine';
import { useEffect, useRef, useState } from 'react';
import { audio } from '../lib/audio';
import { Keyboard } from './Keyboard';

const FROM = 48; // C3: the drone's own octave

/**
 * Holds a note (root + fifth) under the song. The toggle starts and stops it; pressing a key starts it on that
 * note or moves it there. Starts only from a click (iOS); unmounting (leaving the song page) stops it. Each new `note`
 * object (home picked elsewhere on the page, again or not) becomes its note, and moves it if it is on.
 */
export function DronePicker({ note }: { note?: { pc: PitchClass } | null }) {
  const { t } = useLingui();
  const [pc, setPc] = useState<PitchClass>(0);
  const [volume, setVolume] = useState(40);
  const [on, setOn] = useState(false);
  const drone = useRef<Drone | null>(null);
  useEffect(() => () => drone.current?.stop(), []);
  useEffect(() => {
    if (!note) return;
    setPc(note.pc);
    if (drone.current && !drone.current.stopped) drone.current.set(note.pc);
  }, [note]);

  const start = (p: PitchClass) => {
    // A drone stopped elsewhere (stopAll) is replaced, not moved.
    if (drone.current && !drone.current.stopped) drone.current.set(p);
    else drone.current = audio.drone(p, { gain: volume / 100 });
    setOn(true);
  };
  const stop = () => {
    drone.current?.stop();
    drone.current = null;
    setOn(false);
  };

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-4">
        <button
          type="button"
          aria-pressed={on}
          onClick={() => (on ? stop() : start(pc))}
          className="inline-flex h-11 items-center rounded-full bg-raised px-5 font-medium ring-1 ring-line hover:bg-line aria-pressed:bg-accent aria-pressed:text-on-accent"
        >
          <Trans>Drone</Trans>
        </button>
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <Trans>Volume</Trans>
          <input
            type="range"
            min={0}
            max={100}
            value={volume}
            aria-label={t`Drone volume`}
            aria-valuetext={`${volume}%`}
            className="h-11 accent-accent"
            onChange={(e) => {
              const v = Number(e.target.value);
              setVolume(v);
              drone.current?.setGain(v / 100);
            }}
          />
          <span className="w-10 tabular-nums text-muted">{volume}%</span>
        </label>
      </div>
      <Keyboard
        from={FROM}
        to={FROM + 11}
        labels="names"
        label={t`Drone note`}
        lit={[FROM + pc]}
        onKey={(m) => {
          const p = (m % 12) as PitchClass;
          setPc(p);
          start(p);
        }}
      />
    </div>
  );
}
