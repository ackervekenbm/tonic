// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { Trans, useLingui } from '@lingui/react/macro';
import { Check, Play } from 'lucide-react';
import { useState } from 'react';
import { ANCHOR_LABEL_MAX, getAnchor, setAnchor, type Anchor } from '../lib/anchor';
import { audio, useAudioState } from '../lib/audio';
import { Keyboard } from './Keyboard';

const pill =
  'inline-flex h-11 items-center gap-2 rounded-full bg-raised px-5 font-medium ring-1 ring-line transition-transform duration-[var(--dur-fast)] hover:bg-line active:scale-95';
// The stored label of each preset (English, as the store's default); shown translated.
const PRESETS: Anchor[] = [
  { midi: 69, label: 'A, the tuning note' },
  { midi: 40, label: 'E, the low E string' },
  { midi: 60, label: 'C, middle C' },
];
const unlockFailed = (err: unknown) => console.error('audio unlock failed', err);
const isPreset = (a: Anchor) => PRESETS.findIndex((p) => p.midi === a.midi && p.label === a.label);

/** Choose the anchor note: three presets or your own song's first note (picked on the keyboard, with a label). Per user. */
export function AnchorPicker({ userId }: { userId: string }) {
  const { t } = useLingui();
  const [anchor, setState] = useState(() => getAnchor(userId));
  const [own, setOwn] = useState(() => isPreset(anchor) < 0);
  const names = [t`A, the tuning note`, t`E, the low E string`, t`C, middle C`];
  const save = (a: Anchor) => {
    setAnchor(userId, a);
    setState(a);
  };
  const choice = own ? 'own' : String(isPreset(anchor));
  // No sound pill: any tap here unlocks audio (as on lesson pages), and Play waits for it.
  const sound = useAudioState();
  const unlockOnTap = sound === 'locked' || sound === 'interrupted' ? () => void audio.unlock().catch(unlockFailed) : undefined;
  const play = () =>
    void audio.unlock().then(
      () => audio.playNow(anchor.midi, 'piano'),
      unlockFailed,
    );
  return (
    <fieldset className="grid gap-3" onPointerDownCapture={unlockOnTap} onClickCapture={unlockOnTap}>
      <legend className="mb-3 font-medium">
        <Trans>Your anchor note</Trans>
      </legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {[...names, t`My own song's first note`].map((label, i) => {
          const id = i < PRESETS.length ? String(i) : 'own';
          return (
            <label
              key={id}
              className="flex cursor-pointer items-center gap-2 rounded-xl p-4 ring-1 ring-field-line transition-shadow duration-[var(--dur-fast)] has-[:checked]:ring-2 has-[:checked]:ring-ring has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring"
            >
              <input
                type="radio"
                name={`anchor-${userId}`}
                value={id}
                checked={choice === id}
                onChange={() => {
                  setOwn(id === 'own');
                  // Your own: same note until you pick one, no label yet (so it never reads as a preset).
                  save(id === 'own' ? { midi: anchor.midi, label: '' } : PRESETS[i]!);
                }}
                className="sr-only"
              />
              <span className="font-medium">{label}</span>
              {choice === id && <Check aria-hidden className="ml-auto size-5 shrink-0 text-accent" strokeWidth={3} />}
            </label>
          );
        })}
      </div>
      {own && (
        <div className="grid gap-3">
          <p className="text-sm text-muted">
            <Trans>Find your song's first note on the keyboard: tap keys until one matches it.</Trans>
          </p>
          <Keyboard from={36} to={72} labels="names" playOnPress lit={[anchor.midi]} scrollTo={anchor.midi} onKey={(midi) => save({ ...anchor, midi })} />
          <label className="grid gap-1 text-sm font-medium">
            <Trans>Song</Trans>
            <input
              type="text"
              maxLength={ANCHOR_LABEL_MAX}
              value={anchor.label}
              onChange={(e) => save({ ...anchor, label: e.target.value })}
              className="h-12 w-full rounded-xl bg-surface px-4 text-base font-normal text-fg ring-1 ring-field-line transition-shadow duration-[var(--dur-fast)] focus:ring-2 focus:ring-ring focus:outline-none"
            />
          </label>
        </div>
      )}
      <button type="button" onClick={play} disabled={sound === 'loading'} className={`${pill} justify-self-start disabled:opacity-60`}>
        <Play aria-hidden className="size-4" />
        {sound === 'loading' ? <Trans>Loading sounds…</Trans> : <Trans>Play your anchor</Trans>}
      </button>
    </fieldset>
  );
}
