// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { plural } from '@lingui/core/macro';
import { Trans, useLingui } from '@lingui/react/macro';
import { localDay } from '@tonic/engine';
import type { AttemptRecord } from '@tonic/shared';
import { bucket, calendarWeeks } from '../progress/history';

// Practised days carry a ring as well as a shade, so they never depend on a faint fill.
const shade = ['bg-raised ring-1 ring-line', 'bg-accent/45 ring-1 ring-accent', 'bg-accent/75 ring-1 ring-accent', 'bg-accent ring-1 ring-accent'];

/** 12 weeks of days (columns are weeks, rows Monday to Sunday); every cell carries its date and count in words. */
export function PracticeCalendar({ attempts, tzOffsetMin }: { attempts: AttemptRecord[]; tzOffsetMin: number }) {
  const { i18n, t } = useLingui();
  const today = localDay(Date.now(), tzOffsetMin);
  const fmt = new Intl.DateTimeFormat(i18n.locale, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  const label = (day: number, n: number) =>
    `${fmt.format(day * 86_400_000)}: ${n === 0 ? t`no answers` : plural(n, { one: '# answer', other: '# answers' })}`;
  const legend = [t`no answers`, t`1–9 answers`, t`10–19 answers`, t`20 or more answers`];
  return (
    <div>
      <ul aria-labelledby="practice-days" className="grid grid-flow-col grid-rows-7 gap-1" style={{ gridTemplateColumns: 'repeat(12, minmax(0, 1fr))' }}>
        {calendarWeeks(attempts, today, tzOffsetMin).flatMap((week) =>
          week.map((c) =>
            c.future ? (
              <li key={c.day} aria-hidden className="aspect-square" />
            ) : (
              <li key={c.day} className={`aspect-square rounded-sm ${shade[bucket(c.count)]}`}>
                <span className="sr-only">{label(c.day, c.count)}</span>
              </li>
            ),
          ),
        )}
      </ul>
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        {legend.map((l, i) => (
          <li key={l} className="flex items-center gap-1.5">
            <span aria-hidden className={`size-3 rounded-sm ${shade[i]}`} />
            {l}
          </li>
        ))}
      </ul>
      <p className="sr-only">
        <Trans>Each square is a day, oldest week first.</Trans>
      </p>
    </div>
  );
}
