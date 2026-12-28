// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { plural } from '@lingui/core/macro';
import { Trans, useLingui } from '@lingui/react/macro';
import { createLazyRoute, Link, Navigate } from '@tanstack/react-router';
import type { Lesson } from '@tonic/content';
import { Fragment, useState } from 'react';
import { Loading } from '../components/Loading';
import { Spoken } from '../components/Spoken';
import { COACH } from '../exercises/registry';
import { useSession } from '../lib/auth';
import { useTitle } from '../lib/title';
import { focusOnMount, pill } from '../lib/ui';
import { runPlan } from '../practice/plan';
import { content, findLesson } from '../practice/usePracticeSession';
import { isPassed, PASS, testTemplates, type LessonProgress, type RunKind } from '../progress/lessonProgress';
import { isLessonSeen, seenLessons } from '../progress/seen';
import { useProgress } from '../progress/useProgress';
import { EndNav, FullScreen, lessonAfter, NotFound, PracticeRun, primary, useProgressAfter, type Session } from './practice';

function CheckPage() {
  const { lessonId } = Route.useParams();
  const { t } = useLingui();
  useTitle(findLesson(lessonId)?.title ?? t`Not found`);
  return <FullScreen>{findLesson(lessonId) ? <Check key={lessonId} lessonId={lessonId} /> : <NotFound />}</FullScreen>;
}

/** A lesson's test, or its re-test or review when one is due. Never for a lesson with nothing graded (hum only). */
function Check({ lessonId }: { lessonId: string }) {
  const userId = useSession().data?.user.id ?? '';
  const { runs, attempts, lessons, loaded } = useProgress();
  const lesson = findLesson(lessonId)!;
  // Follows the log until the run's first answer (a pull may land after it opens), then holds: its own answers don't change what it is.
  const [lock, setLock] = useState<RunKind>();
  const [round, setRound] = useState(0);
  if (!loaded) return <Loading />;
  const p = lessons.get(lessonId)!;
  // Passed with nothing due: another test wouldn't count, so none runs.
  const kind = lock ?? p.due ?? (isPassed(p) ? p : 'test');
  if (!testTemplates(lesson, content).length || !isLessonSeen(lesson, seenLessons(userId), runs))
    return <Navigate to="/learn/$lessonId" params={{ lessonId }} replace />;
  if (typeof kind !== 'string')
    return (
      <>
        <NothingDue lesson={lesson} progress={kind} />
        <EndNav />
      </>
    );
  return (
    <PracticeRun
      key={`${round}:${kind}`}
      plan={runPlan(lesson, kind, attempts, content)}
      run={{ lesson: lessonId, kind }}
      onAnswer={() => setLock(kind)}
      summary={(s) => (
        <CheckEnd
          lesson={lesson}
          kind={kind}
          s={s}
          onAgain={() => {
            setLock(undefined);
            setRound((n) => n + 1);
          }}
        />
      )}
    />
  );
}

/** A passed lesson with no re-test or review due: when the next one opens. */
function NothingDue({ lesson, progress: { retestsDone, nextDay } }: { lesson: Lesson; progress: LessonProgress }) {
  const { i18n } = useLingui();
  const day = (options: Intl.DateTimeFormatOptions) => (nextDay !== null ? i18n.date(new Date(nextDay * 86_400_000), { ...options, timeZone: 'UTC' }) : '');
  const weekday = day({ weekday: 'long' });
  const date = day({ day: 'numeric', month: 'long' }); // a review can be 60 days away
  return (
    <section className="grid flex-1 place-content-center justify-items-center gap-5 text-center">
      <h1 className="text-2xl font-semibold tracking-tight text-balance">
        {nextDay === null ? (
          <Trans>Mastered.</Trans>
        ) : retestsDone < 2 ? (
          <Trans>Passed. Re-test opens on {weekday}.</Trans>
        ) : (
          <Trans>Passed. Next review on {date}.</Trans>
        )}
      </h1>
      <div className="flex flex-wrap justify-center gap-3">
        <Link to="/learn" className={primary}>
          <Trans>Back to Learn</Trans>
        </Link>
        <Link to="/practice/$lessonId" params={{ lessonId: lesson.id }} className={pill}>
          <Trans>Practise</Trans>
        </Link>
      </div>
    </section>
  );
}

/** The two answers missed most, each named as its kind's feedback names it. */
function MissedMost({ wrong }: { wrong: Session['wrong'] }) {
  const counts = new Map<string, number>();
  for (const q of wrong) {
    const label = COACH[q.kind].name?.(q.answer, q) ?? q.answer;
    if (label) counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  const top = [...counts].sort((a, b) => b[1] - a[1]).slice(0, 2);
  if (!top.length) return null;
  return (
    <p className="text-balance text-muted">
      <Trans>Missed most:</Trans>{' '}
      {top.map(([label, n], i) => (
        <Fragment key={label}>
          {i > 0 && ', '}
          <Spoken text={label} /> ({plural(n, { one: '# time', other: '# times' })})
        </Fragment>
      ))}
    </p>
  );
}

function CheckEnd({ lesson, kind, s, onAgain }: { lesson: Lesson; kind: RunKind; s: Session; onAgain: () => void }) {
  const { i18n } = useLingui();
  const after = useProgressAfter(lesson);
  const { lessons } = useProgress();
  if (!after) return null;
  const { right, graded: total } = s;
  const need = Math.ceil(total * PASS);
  const passed = total > 0 && right / total >= PASS;
  const next = lessonAfter(lesson.id);
  const { step, nextDay } = after.progress;
  const back = (
    <Link to="/learn" className={kind === 'test' && passed && next ? pill : passed ? primary : 'inline-flex h-11 items-center px-4 text-sm font-medium text-muted hover:text-fg'}>
      <Trans>Back to Learn</Trans>
    </Link>
  );
  if (passed) {
    const weekday = nextDay !== null ? i18n.date(new Date(nextDay * 86_400_000), { weekday: 'long', timeZone: 'UTC' }) : '';
    const days = nextDay !== null ? nextDay - after.today : 0;
    return (
      <section className="grid flex-1 place-content-center justify-items-center gap-5 text-center">
        <h1 ref={focusOnMount} tabIndex={-1} className="text-2xl font-semibold tracking-tight tabular-nums outline-none">
          <Trans>
            Passed: {right} of {total}.
          </Trans>
        </h1>
        {kind === 'test' && (
          <p className="text-muted">
            {next ? (
              <Trans>Next lesson open: {next.title}.</Trans>
            ) : content.lessons.every((l) => l.id === lesson.id || (lessons.get(l.id) && isPassed(lessons.get(l.id)!))) ? (
              <Trans>Every lesson is passed.</Trans>
            ) : null}{' '}
            <Trans>Re-test from tomorrow.</Trans>
          </p>
        )}
        {kind === 'retest' && <p className="text-muted">{step === 'mastered' ? <Trans>Mastered.</Trans> : <Trans>Re-test 2 opens on {weekday}.</Trans>}</p>}
        {kind === 'review' && (
          <p className="text-muted">
            {plural(days, { one: 'Next review in # day.', other: 'Next review in # days.' })}
          </p>
        )}
        <div className="flex flex-wrap justify-center gap-3">
          {kind === 'test' && next && (
            <Link to="/learn/$lessonId" params={{ lessonId: next.id }} className={primary}>
              <Trans>Next lesson: {next.title}</Trans>
            </Link>
          )}
          {back}
        </div>
      </section>
    );
  }
  return (
    <section className="grid flex-1 place-content-center justify-items-center gap-5 text-center">
      <h1 ref={focusOnMount} tabIndex={-1} className="text-2xl font-semibold tracking-tight tabular-nums outline-none">
        <Trans>
          {right} of {total}: it needs {need}.
        </Trans>
      </h1>
      <MissedMost wrong={s.wrong} />
      {/* A failed re-test or review comes back the next day; trying again today wouldn't count. */}
      {kind !== 'test' && (
        <p className="text-muted">
          <Trans>It comes back tomorrow.</Trans>
        </p>
      )}
      <div className="flex flex-wrap justify-center gap-3">
        <Link to="/practice/$lessonId" params={{ lessonId: lesson.id }} className={primary}>
          <Trans>Practise</Trans>
        </Link>
        {kind === 'test' && (
          <button type="button" onClick={onAgain} className={pill}>
            <Trans>Try again</Trans>
          </button>
        )}
      </div>
      {back}
    </section>
  );
}

export const Route = createLazyRoute('/_app/test/$lessonId')({ component: CheckPage });
