// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { plural } from '@lingui/core/macro';
import { useLingui } from '@lingui/react/macro';
import { localDay, weekDays } from '@tonic/engine';
import type { AttemptRecord } from '@tonic/shared';
import { useLayoutEffect, useRef, useState } from 'react';
import { bucket, calendarWeeks } from '../progress/history';

// Practised days carry a ring as well as a shade, so they never depend on a faint fill.
const shade = ['bg-raised ring-1 ring-line', 'bg-accent/45 ring-1 ring-accent', 'bg-accent/75 ring-1 ring-accent', 'bg-accent ring-1 ring-accent'];
const DAY = 86_400_000;

/**
 * Weeks of days (columns are weeks, rows Monday to Sunday), from the week of the first answer (at least 4, at most 12),
 * with month and weekday cues. One picture with a one-line summary for assistive tech; each day's count is its tooltip.
 */
export function PracticeCalendar({ attempts, tzOffsetMin }: { attempts: AttemptRecord[]; tzOffsetMin: number }) {
  const { i18n, t } = useLingui();
  const today = localDay(Date.now(), tzOffsetMin);
  const first = attempts.reduce((d, a) => Math.min(d, localDay(Date.parse(a.clientTs), tzOffsetMin)), today);
  const weeks = Math.min(12, Math.max(4, (weekDays(today)[0]! - weekDays(first)[0]!) / 7 + 1));
  const grid = calendarWeeks(attempts, today, tzOffsetMin, weeks);
  const days = grid.flat().filter((c) => c.count > 0).length;
  const fmt = new Intl.DateTimeFormat(i18n.locale, { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  const month = new Intl.DateTimeFormat(i18n.locale, { month: 'short', timeZone: 'UTC' });
  const weekday = new Intl.DateTimeFormat(i18n.locale, { weekday: 'short', timeZone: 'UTC' });
  const label = (day: number, n: number) => `${fmt.format(day * DAY)}: ${n === 0 ? t`no answers` : plural(n, { one: '# answer', other: '# answers' })}`;
  const legend = [t`no answers`, t`1–9 answers`, t`10–19 answers`, t`20 or more answers`];
  // A month's name over its first week, unless the next week starts another month (no overlapping names).
  const monthOf = (w: number) => new Date(grid[w]![0]!.day * DAY).getUTCMonth();
  const monthAt = (w: number) => (w === 0 || monthOf(w) !== monthOf(w - 1)) && (w + 1 >= weeks || monthOf(w + 1) === monthOf(w));
  // Too wide for a narrow screen, it scrolls, and only then is a tab stop. Safari has no other way in from the keyboard.
  const scroller = useRef<HTMLDivElement>(null);
  const [scrolls, setScrolls] = useState(false);
  useLayoutEffect(() => {
    const el = scroller.current!;
    const fit = () => setScrolls(el.scrollWidth > el.clientWidth);
    fit();
    if (typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(fit);
    watch.observe(el);
    return () => watch.disconnect();
  }, [weeks]);
  return (
    <div>
      {/* Reversed, so it starts at the newest week; the margin keeps it on the left where it fits. */}
      <div
        ref={scroller}
        {...(scrolls && { tabIndex: 0, role: 'group', 'aria-labelledby': 'practice-days' })}
        className="flex flex-row-reverse overflow-x-auto rounded-sm p-px pr-2 focus-visible:outline-2 focus-visible:outline-ring"
      >
        <div
          role="img"
          aria-labelledby="practice-days"
          aria-describedby="practice-days-summary"
          className="mr-auto inline-grid shrink-0 gap-1 text-xs text-muted"
          style={{ gridTemplateColumns: `auto repeat(${weeks}, 1.125rem)`, gridTemplateRows: 'auto repeat(7, 1.125rem)' }}
        >
          {grid.map((week, w) =>
            monthAt(w) ? (
              <span key={`m${w}`} className="whitespace-nowrap" style={{ gridRow: 1, gridColumn: w + 2 }}>
                {month.format(week[0]!.day * DAY)}
              </span>
            ) : null,
          )}
          {/* Behind the weekday names, so scrolled days slide under one straight edge. */}
          <span className="sticky -left-px -my-px bg-surface" style={{ gridRow: '2 / span 7', gridColumn: 1 }} />
          {/* Monday, Wednesday and Friday, as wall calendars cue the rows. */}
          {[0, 2, 4].map((i) => (
            <span key={`d${i}`} className="sticky left-0 bg-surface pr-1 leading-[1.125rem]" style={{ gridRow: i + 2, gridColumn: 1 }}>
              {weekday.format(grid[0]![i]!.day * DAY)}
            </span>
          ))}
          {grid.flatMap((week, w) =>
            week.map((c, i) =>
              c.future ? null : (
                <span
                  key={c.day}
                  title={label(c.day, c.count)}
                  className={`rounded-sm ${shade[bucket(c.count)]}`}
                  style={{ gridRow: i + 2, gridColumn: w + 2 }}
                />
              ),
            ),
          )}
        </div>
      </div>
      <p id="practice-days-summary" className="sr-only">
        {plural(days, { one: `Practised on # day in the last ${weeks} weeks.`, other: `Practised on # days in the last ${weeks} weeks.` })}
      </p>
      <ul aria-hidden className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        {legend.map((l, i) => (
          <li key={l} className="flex items-center gap-1.5">
            <span className={`size-3 rounded-sm ${shade[i]}`} />
            {l}
          </li>
        ))}
      </ul>
    </div>
  );
}
