// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { Trans, useLingui } from '@lingui/react/macro';
import { MASTERY_DAYS, MASTERY_KEYS, type Mastery, type MasteryClass } from '@tonic/engine';
import { Check } from 'lucide-react';
import type { ReactNode } from 'react';
import { stagedTimbres } from '../practice/plan';

/**
 * Every condition mastery needs (engine `masteryOf`), each ticked or counted, so nothing waits to be revealed until the
 * one before it holds. Shown after a session, so today already counts as one of its days.
 */
/** `cls`: the skill's mastery class; `piano` (#162, heard on piano only) has keys but no instruments row. */
export function MasteryChecklist({ mastery: m, cls, title }: { mastery: Mastery; cls: MasteryClass; title: string }) {
  const { t } = useLingui();
  const tenths = Math.floor(m.accuracy * 10); // never rounds up to the 9 in 10 mastery needs
  // Questions start on piano; other instruments come in once the skill holds 8 in 10 over 10 answers (plan.ts).
  const othersNext = stagedTimbres(m, ['piano', 'organ']).length > 1;
  const rows: { done: boolean; label: ReactNode; hint?: ReactNode }[] = [
    {
      done: m.trials >= 20,
      label: m.trials >= 20 ? <Trans>20 answers</Trans> : <Trans>20 answers: {m.trials} so far</Trans>,
    },
    {
      done: m.trials >= 20 && m.accuracy >= 0.9,
      label: m.accuracy >= 0.9 ? <Trans>9 in 10 right</Trans> : <Trans>9 in 10 right: about {tenths} in 10 so far</Trans>,
      hint: m.trials >= 20 ? <Trans>Counted over your last 20 answers.</Trans> : undefined,
    },
    ...(cls !== 'theory'
      ? [
          {
            done: m.keys >= MASTERY_KEYS,
            label: m.keys >= MASTERY_KEYS ? <Trans>{MASTERY_KEYS} different keys</Trans> : <Trans>{MASTERY_KEYS} different keys: {m.keys} so far</Trans>,
            hint: <Trans>Questions change key by themselves; keep practising.</Trans>,
          },
        ]
      : []),
    ...(cls === 'ear'
      ? [
          {
            done: m.timbres >= 2,
            label: m.timbres >= 2 ? <Trans>2 instruments</Trans> : <Trans>2 instruments: piano only so far</Trans>,
            hint: othersNext ? (
              <Trans>Your next session brings in other instruments.</Trans>
            ) : (
              <Trans>Other instruments come in once you get 8 in 10 right on piano.</Trans>
            ),
          },
        ]
      : []),
    {
      done: m.days >= MASTERY_DAYS,
      label: m.days >= MASTERY_DAYS ? <Trans>{MASTERY_DAYS} different days</Trans> : <Trans>{MASTERY_DAYS} different days: {m.days} so far</Trans>,
      hint: <Trans>Today counts. Come back on another day; any day will do.</Trans>,
    },
  ];
  // One hint, on the first row still to do: what comes next, without a wall of text on a phone.
  const next = rows.findIndex((r) => !r.done && r.hint);
  return (
    <ul aria-label={t`To master ${title}`} className="grid gap-1 text-sm">
      {rows.map((r, i) => (
        <li key={i} className="flex gap-2">
          {r.done ? (
            <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-accent" />
          ) : (
            <span aria-hidden className="mt-0.5 size-4 shrink-0 rounded-full ring-1 ring-muted ring-inset" />
          )}
          <span className={r.done ? 'text-muted' : ''}>
            <span className="sr-only">{r.done ? t`Done:` : t`To do:`} </span>
            {r.label}
            {i === next && <span className="block text-muted">{r.hint}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}
