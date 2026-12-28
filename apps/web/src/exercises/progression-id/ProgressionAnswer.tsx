// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { PROGRESSIONS, romanLabel, type ProgressionIdQuestion, type ProgressionSet } from '@tonic/engine';
import { Choices } from '../Choices';
import type { AnswerProps } from '../registry';

/** A progression's name, as the buttons and feedback show it. */
export const progressionName = (id: string) =>
  ({
    axis: t`Axis`, 'axis-vi': t`Axis from vi`, 'doo-wop': t`Doo-wop`, 'fifties-ii': t`Fifties with ii`, 'three-chord': t`Three-chord`,
    authentic: t`Authentic`, plagal: t`Plagal`, half: t`Half`, deceptive: t`Deceptive`,
    'mixo-vamp': t`Mixolydian vamp`, 'minor-iv': t`Minor iv`, 'aeolian-climb': t`Aeolian climb`,
  })[id] ?? id;
/** Its numerals as they read, joined by en dashes: "I–V–vi–IV". */
export const numerals = (set: ProgressionSet, id: string) => PROGRESSIONS[set][id]!.map((r) => romanLabel(r)).join('–');
/** As a screen reader says it: "Mixolydian vamp: I, flat VII, IV, I". */
const spokenName = (set: ProgressionSet, id: string) => {
  const chords = PROGRESSIONS[set][id]!.map((r) => {
    const label = romanLabel(r);
    return label.startsWith('♭') ? t`flat ${label.slice(1)}` : label;
  });
  return `${progressionName(id)}: ${chords.join(', ')}`;
};

/**
 * One button per progression: its numerals ("I–V–vi–IV") and its name; keys 1–n. Feedback lights each numeral as its
 * bar sounds (`lit` is "<id>:<bar>"). With `onPreview` (practice round) a tap plays that progression in the key and selects
 * it; Check commits.
 */
export function ProgressionAnswer({ q, phase, onAnswer, onPreview, onReplay, selected, chosen, lit }: AnswerProps) {
  const p = q as ProgressionIdQuestion;
  const choices = p.choices.map((id) => ({
    id,
    name: spokenName(p.params.set, id),
    label: (
      <span className="flex flex-col items-center gap-1">
        {/* Smaller and tighter on a phone, so the longest, "I–♭VI–♭VII–I", fits a third of an iPhone SE. */}
        <span className="text-sm max-sm:-mx-1.5 sm:text-xl">
          {PROGRESSIONS[p.params.set][id]!.map((r, i) => (
            <span key={i}>
              {i > 0 && '–'}
              {/* Every numeral padded the same on both sides, so the gaps around each dash match ("I–V", not "I –V"); a lit
                  "I" still gets a whole pill and nothing shifts. */}
              <span className={`inline-block rounded-md px-px sm:px-0.5 ${lit === `${id}:${i}` ? 'bg-accent text-bg' : ''}`}>{romanLabel(r)}</span>
            </span>
          ))}
        </span>
        <span className="text-sm font-normal text-muted">{progressionName(id)}</span>
        {onPreview && phase === 'answering' && (
          <span aria-hidden className="text-xs font-normal text-muted">
            <Trans>Play</Trans>
          </span>
        )}
      </span>
    ),
  }));
  return (
    <Choices
      choices={choices}
      answer={q.answer}
      phase={phase}
      onAnswer={onPreview ?? onAnswer}
      onReplay={onReplay}
      chosen={chosen}
      selected={onPreview ? selected : undefined}
    />
  );
}
