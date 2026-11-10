import { Trans } from '@lingui/react/macro';
import { createLazyRoute } from '@tanstack/react-router';
import { AudioWaveform } from 'lucide-react';

function SongLab() {
  return (
    <section className="grid min-h-[60dvh] place-content-center justify-items-center gap-4 text-center">
      <span className="grid size-16 place-items-center rounded-2xl bg-raised ring-1 ring-line">
        <AudioWaveform aria-hidden className="size-7 text-muted" />
      </span>
      <h1 className="text-3xl font-semibold tracking-tight">
        <Trans>Song lab</Trans>
      </h1>
      <p className="text-muted">
        <Trans>Coming in a later update</Trans>
      </p>
    </section>
  );
}

export const Route = createLazyRoute('/_app/song-lab')({ component: SongLab });
