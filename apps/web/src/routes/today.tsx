// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { plural } from '@lingui/core/macro';
import { Trans, useLingui } from '@lingui/react/macro';
import { createLazyRoute, Link, type LinkProps } from '@tanstack/react-router';
import { practiceDays, weekDays } from '@tonic/engine';
import { ArrowRight } from 'lucide-react';
import { useMemo } from 'react';
import { Loading } from '../components/Loading';
import { StyleSetting } from '../components/StyleSetting';
import { useSession } from '../lib/auth';
import { content, findLesson } from '../practice/usePracticeSession';
import { CHECK_SIZE, todayList } from '../progress/lessonProgress';
import { seenLessons } from '../progress/seen';
import { testOutTemplates } from '../progress/testOut';
import { useProgress } from '../progress/useProgress';
import { useTitle } from '../lib/title';

/** The part of the day on the device's clock: night 0–5 h, morning 5–12 h, afternoon 12–18 h, evening 18–24 h. */
export const greeting = (now: Date): 'night' | 'morning' | 'afternoon' | 'evening' => {
  const h = now.getHours();
  return h < 5 ? 'night' : h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening';
};

/** One thing to start: its name, what it is, and a round arrow. The whole row is the link. */
function Row({ title, detail, ...link }: { title: string; detail: string } & Pick<LinkProps, 'to' | 'params'>) {
  return (
    <li>
      <Link
        {...link}
        aria-label={`${title}, ${detail}`}
        className="flex min-h-11 items-center gap-4 p-4 transition-colors duration-[var(--dur-fast)] hover:bg-raised focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      >
        <span className="min-w-0 flex-1">
          <span className="block font-medium">{title}</span>
          <span className="block text-sm text-muted">{detail}</span>
        </span>
        <span aria-hidden className="grid size-11 shrink-0 place-items-center rounded-full bg-accent text-on-accent">
          <ArrowRight className="size-5" />
        </span>
      </Link>
    </li>
  );
}

function Today() {
  const { lessons, today, runs, attempts, loaded } = useProgress();
  const { i18n, t } = useLingui();
  useTitle(t`Today`);
  const dayInitial = new Intl.DateTimeFormat(i18n.locale, { weekday: 'narrow', timeZone: 'UTC' });
  const user = useSession().data?.user;
  const userId = user?.id ?? '';
  const name = user?.name?.trim().split(/\s+/)[0] ?? '';
  const part = greeting(new Date());
  const hello = name
    ? { night: t`Up late, ${name}?`, morning: t`Good morning, ${name}.`, afternoon: t`Good afternoon, ${name}.`, evening: t`Good evening, ${name}.` }[part]
    : { night: t`Up late?`, morning: t`Good morning.`, afternoon: t`Good afternoon.`, evening: t`Good evening.` }[part];
  const { checks, next } = todayList(content, lessons, seenLessons(userId));
  const nextLesson = next && findLesson(next.lesson);
  const days = useMemo(() => practiceDays(attempts), [attempts]);
  const week = weekDays(today).map((d) => days.has(d));
  const done = week.filter(Boolean).length;
  // Until the first answer is logged: what Tonic teaches and how a lesson goes, and one way in. Nothing to count yet.
  const welcome = loaded && attempts.length === 0;
  // Review Focus 1: someone already practising a later course likely knows the one the next lesson is in.
  const courseAt = content.courses.findIndex((c) => c.lessons.includes(next?.lesson ?? ''));
  const skipCourse = content.courses[courseAt];
  // Lesson runs only: old untagged answers and test-outs don't count as practising a course.
  const practiced = new Set(runs.map((r) => r.lesson));
  const offerTestOut =
    !!skipCourse && testOutTemplates(skipCourse.id).length > 0 && content.courses.slice(courseAt + 1).some((c) => c.lessons.some((id) => practiced.has(id)));
  return (
    <section className="pt-6 lg:pt-0">
      <p className="text-lg wrap-anywhere text-muted">{hello}</p>
      <h1 className="mt-2 text-4xl font-semibold tracking-tight text-balance lg:text-5xl">
        {welcome ? <Trans>Welcome to Tonic.</Trans> : <Trans>Ready when you are.</Trans>}
      </h1>
      {welcome && (
        <div className="mt-4 grid max-w-prose gap-3 text-lg text-muted">
          <p>
            <Trans>
              Tonic trains your ear to hear home, the note a key settles on, and every other note by where it sits from home, in any key. You start
              with the notes and the keyboard.
            </Trans>
          </p>
          <p>
            <Trans>Each lesson begins with a short explanation you can listen to, then practice rounds that don't count, then a test.</Trans>
          </p>
        </div>
      )}
      {!loaded && (
        <div className="mt-8">
          <Loading />
        </div>
      )}
      {loaded && checks.length === 0 && !next && (
        <p className="mt-8 text-lg text-muted">
          <Trans>Everything's passed. Practise any lesson from Learn.</Trans>
        </p>
      )}
      {loaded && (checks.length > 0 || next) && (
        <ul className="mt-8 divide-y divide-line overflow-hidden rounded-2xl bg-surface ring-1 ring-line">
          {checks.map((c) => (
            <Row
              key={c.lesson}
              to="/test/$lessonId"
              params={{ lessonId: c.lesson }}
              title={findLesson(c.lesson)?.title ?? c.lesson}
              detail={c.kind === 'retest' ? t`Re-test · ${CHECK_SIZE} questions` : t`Review · ${CHECK_SIZE} questions`}
            />
          ))}
          {next && nextLesson && (
            <Row
              to={next.action === 'read' ? '/learn/$lessonId' : next.action === 'test' ? '/test/$lessonId' : '/practice/$lessonId'}
              params={{ lessonId: next.lesson }}
              title={nextLesson.title}
              detail={
                welcome
                  ? next.action === 'read' ? t`Start the first lesson` : t`Continue the first lesson`
                  : next.action === 'read' ? t`Read` : next.action === 'test' ? t`Test` : t`Practise`
              }
            />
          )}
          {offerTestOut && (
            <Row to="/test-out/$courseId" params={{ courseId: skipCourse.id }} title={skipCourse.title} detail={t`Already know this? Skip ahead`} />
          )}
        </ul>
      )}
      {welcome && (
        <div className="mt-10">
          <StyleSetting welcome />
        </div>
      )}
      {loaded && !welcome && (
        <div className="mt-10">
          <p className="font-medium">
            {plural(done, { one: 'Practised # day this week', other: 'Practised # days this week' })}
          </p>
          <div role="img" aria-label={t`Practised ${done} of 7 days this week`} className="mt-2 flex gap-2">
            {week.map((on, i) => (
              <span key={i} aria-hidden="true" className="grid w-5 justify-items-center gap-1 text-xs text-muted">
                <span className={`size-4 rounded-full border border-accent ${on ? 'bg-accent' : ''}`} />
                {dayInitial.format(weekDays(today)[i]! * 86_400_000)}
              </span>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

export const Route = createLazyRoute('/_app/')({ component: Today });
