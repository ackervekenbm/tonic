// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { Trans } from '@lingui/react/macro';
import { Volume2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { setAudioChecked, useAudioChecked } from '../lib/audioCheck';
import { AudioCheck } from './AudioCheck';
import { audio, useAudioState } from '../lib/audio';

// A rejected unlock (e.g. NotAllowedError) leaves the gate up for another tap.
const unlock = () => void audio.unlock().catch((err: unknown) => console.error('audio unlock failed', err));

// Blocks the player until audio is unlocked, so nothing ever advances silently (iOS, background tabs).
const STYLE = {
  // Takes over the player area: nothing else to do until sound works.
  full: ['flex min-h-[50vh] w-full flex-col justify-center gap-4 rounded-2xl bg-surface p-8 text-lg', 'size-10'],
  // Inline, button-sized: one per lesson example.
  compact: ['inline-flex h-11 shrink-0 gap-2 rounded-full bg-raised px-5', 'size-4'],
} as const;

export function SoundGate({
  children,
  size = 'full',
  state: forced,
}: {
  children: ReactNode;
  size?: keyof typeof STYLE;
  /** Overrides the engine state; for the dev widgets page only. */
  state?: ReturnType<typeof useAudioState>;
}) {
  const live = useAudioState();
  const state = forced ?? live;
  const checked = useAudioChecked();
  if (state === 'ready') {
    if (size === 'compact' || checked) return children;
    return <AudioCheck onDone={setAudioChecked} />;
  }
  const loading = state === 'loading';
  return (
    <button
      type="button"
      disabled={loading}
      aria-busy={loading}
      // pointerdown unlocks as early as possible; click too, because touch pointerdown is not a user
      // activation on mobile browsers (and keyboard has no pointerdown). unlock() is idempotent.
      onPointerDown={unlock}
      onClick={unlock}
      className={`${STYLE[size][0]} items-center font-medium ring-1 ring-line transition-opacity duration-[var(--dur-fast)] focus-visible:outline-2 focus-visible:outline-ring active:opacity-80 disabled:opacity-60`}
    >
      <Volume2 aria-hidden className={`${STYLE[size][1]} text-accent`} />
      {state === 'interrupted' ? (
        <Trans>Sound paused — tap to resume</Trans>
      ) : loading ? (
        <Trans>Loading sounds…</Trans>
      ) : (
        <Trans>Tap to enable sound</Trans>
      )}
    </button>
  );
}
