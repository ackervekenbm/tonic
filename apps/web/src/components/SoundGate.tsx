import { Trans } from '@lingui/react/macro';
import { Volume2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { audio, useAudioState } from '../lib/audio';

// A rejected unlock (e.g. NotAllowedError) leaves the gate up for another tap.
const unlock = () => void audio.unlock().catch((err: unknown) => console.error('audio unlock failed', err));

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
      // pointerdown unlocks as early as possible; click too, because touch pointerdown is not a user
      // activation on mobile browsers (and keyboard has no pointerdown). unlock() is idempotent.
      onPointerDown={unlock}
      onClick={unlock}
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
