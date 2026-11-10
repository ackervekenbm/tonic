import { Trans } from '@lingui/react/macro';
import { Volume2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { audio, useAudioState } from '../lib/audio';

// Blocks the player until audio is unlocked, so nothing ever advances silently (iOS, background tabs).
export function SoundGate({ children }: { children: ReactNode }) {
  const state = useAudioState();
  if (state === 'ready') return children;
  const loading = state === 'loading';
  return (
    <button
      type="button"
      disabled={loading}
      aria-busy={loading}
      // pointerdown keeps the unlock inside the earliest user gesture; detail 0 = keyboard activation.
      onPointerDown={() => void audio.unlock()}
      onClick={(e) => e.detail === 0 && void audio.unlock()}
      className="flex min-h-[50vh] w-full flex-col items-center justify-center gap-4 rounded-2xl bg-surface p-8 text-lg font-medium ring-1 ring-line transition-opacity duration-[var(--dur-fast)] focus-visible:outline-2 focus-visible:outline-ring active:opacity-80 disabled:opacity-60"
    >
      <Volume2 aria-hidden className="size-10 text-accent" />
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
