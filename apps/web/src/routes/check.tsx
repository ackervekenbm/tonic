// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { plural } from '@lingui/core/macro';
import { Trans, useLingui } from '@lingui/react/macro';
import { createLazyRoute, Link, Navigate } from '@tanstack/react-router';
import type { Lesson } from '@tonic/content';
import { localDay } from '@tonic/engine';
import { Fragment, useState } from 'react';
import { Spoken } from '../components/Spoken';
import { COACH } from '../exercises/registry';
import { useSession } from '../lib/auth';
import { useTitle } from '../lib/title';
import { runPlan } from '../practice/plan';
import { content, findLesson } from '../practice/usePracticeSession';
import { isPassed, lessonProgress, PASS, runsOf, testTemplates, type LessonProgress, type RunKind } from '../progress/lessonProgress';
import { isLessonSeen, seenLessons } from '../progress/seen';
import { testedOutCourses } from '../progress/testOut';
import { useMastery } from '../progress/useMastery';
import { FullScreen, lessonAfter, NotFound, pill, PracticeRun, primary, useProgressAfter, type Session } from './practice';

function CheckPage() {
  const { lessonId } = Route.useParams();
  const { t } = useLingui();
  useTitle(findLesson(lessonId)?.title ?? t`Not found`);
  return <FullScreen>{findLesson(lessonId) ? <Check key={lessonId} lessonId={lessonId} /> : <NotFound />}</FullScreen>;
}

/** A lesson's test, or its re-test or review when one is due. Never for a lesson with nothing graded (hum only). */
function Check({ lessonId }: { lessonId: string }) {
  const userId = useSession().data?.user.id ?? '';
  const { practiced, attempts, loaded } = useMastery();
  const lesson = findLesson(lessonId)!;
  // Decided once, when the log is read: this run's own answers don't change what it is.
  const [kind, setKind] = useState<RunKind | LessonProgress>();
  const [round, setRound] = useState(0);
  if (loaded && !kind) {
    const tz = new Date().getTimezoneOffset();
    const p = lessonProgress(lesson, runsOf(attempts, tz, content), attempts, seenLessons(userId), testedOutCourses(attempts, content), localDay(Date.now(), tz), content);
    // Passed with nothing due: another test wouldn't count, so none runs.
    setKind(p.due ?? (isPassed(p) ? p : 'test'));
  }
  if (!loaded || !kind) return null;
  if (!testTemplates(lesson, content).length || !isLessonSeen(lesson, seenLessons(userId), practiced))
    return <Navigate to="/learn/$lessonId" params={{ lessonId }} replace />;
  if (typeof kind !== 'string') return <NothingDue lesson={lesson} progress={kind} />;
  return (
    <PracticeRun
      key={round}
      plan={runPlan(lesson, kind, attempts, content)}
      run={{ lesson: lessonId, kind }}
      summary={(s) => <CheckEnd lesson={lesson} kind={kind} s={s} onAgain={() => setRound((n) => n + 1)} />}
    />
  );
}

/** A passed lesson with no re-test or review due: when the next one opens. */
function NothingDue({ lesson, progress: { retestsDone, nextDay } }: { lesson: Lesson; progress: LessonProgress }) {
  const { i18n } = useLingui();
  const weekday = nextDay !== null ? i18n.date(new Date(nextDay * 86_400_000), { weekday: 'long', timeZone: 'UTC' }) : '';
  return (
    <section className="grid flex-1 place-content-center justify-items-center gap-5 text-center">
      <h1 className="text-2xl font-semibold tracking-tight text-balance">
        {nextDay === null ? (
          <Trans>Mastered.</Trans>
        ) : retestsDone < 2 ? (
          <Trans>Passed. Re-test opens on {weekday}.</Trans>
        ) : (
          <Trans>Passed. Next review on {weekday}.</Trans>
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
        <h1 className="text-2xl font-semibold tracking-tight tabular-nums">
          <Trans>
            Passed: {right} of {total}.
          </Trans>
        </h1>
        {kind === 'retest' && <p className="text-muted">{step === 'mastered' ? <Trans>Mastered.</Trans> : <Trans>Re-test 2 opens on {weekday}.</Trans>}</p>}
        {kind === 'review' && (
          <p className="text-muted">
            <Trans>Next review in {days} days.</Trans>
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
      <h1 className="text-2xl font-semibold tracking-tight tabular-nums">
        <Trans>
          {right} of {total}: the test needs {need}.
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
