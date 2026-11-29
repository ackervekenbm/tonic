// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { Trans } from '@lingui/react/macro';
import { createLazyRoute, Link } from '@tanstack/react-router';
import { useMemo } from 'react';
import { MasteryRing } from '../components/MasteryRing';
import { useSession } from '../lib/auth';
import { content } from '../practice/usePracticeSession';
import { isLessonSeen, seenLessons } from '../progress/seen';
import { courseTemplates, isLessonDone, testedOutCourses } from '../progress/testOut';
import { isMastered, useMastery } from '../progress/useMastery';

const MIN_TRIALS = 5; // fewer answers than this swing the percentage too much to mean anything
const btn = 'inline-flex h-10 items-center rounded-full px-5 text-sm font-medium transition-transform duration-[var(--dur-fast)] active:scale-95';

function Learn() {
  const { mastery, practiced, attempts, loaded } = useMastery();
  const seen = seenLessons(useSession().data?.user.id ?? '');
  const testedOut = useMemo(() => testedOutCourses(attempts), [attempts]);
  return (
    <section className="pt-6 lg:pt-0">
      <h1 className="text-4xl font-semibold tracking-tight">
        <Trans>Learn</Trans>
      </h1>
      {content.courses.map((course) => {
        const skipped = testedOut.has(course.id);
        // Worth offering while some lesson is still to do and the course has questions to ask.
        const canTestOut =
          loaded &&
          !skipped &&
          courseTemplates(course.id).length > 0 &&
          course.lessons.some((id) => {
            const l = content.lessons.find((l) => l.id === id);
            return l && !isLessonDone(l, mastery, seen, testedOut, practiced);
          });
        return (
          <div key={course.id} className="mt-8">
            <h2 className="text-xl font-semibold tracking-tight">{course.title}</h2>
            <p className="mt-1 text-muted">{course.summary}</p>
            {skipped && (
              <p className="mt-2 text-sm font-medium">
                <Trans>Done by test-out</Trans>
              </p>
            )}
            {canTestOut && (
              <Link to="/test-out/$courseId" params={{ courseId: course.id }} className={`${btn} mt-3 bg-raised ring-1 ring-line hover:bg-line`}>
                <Trans>Test out</Trans>
                <span className="sr-only">: {course.title}</span>
              </Link>
            )}
            <ul className="mt-4 grid gap-3">
              {course.lessons.map((id) => {
                const lesson = content.lessons.find((l) => l.id === id);
                if (!lesson) return null;
                const done = lesson.skills.filter((s) => isMastered(mastery, s)).length;
                const started = lesson.exercises.some((t) => practiced.has(t));
                const trials = lesson.skills.map((s) => mastery.get(s)).filter((m) => m && m.trials >= MIN_TRIALS);
                const pct = trials.length ? Math.round((trials.reduce((n, m) => n + m!.accuracy, 0) / trials.length) * 100) : null;
                return (
                  <li key={id} className="flex items-center gap-4 rounded-2xl bg-surface p-4 ring-1 ring-line">
                    <MasteryRing mastered={done} total={lesson.skills.length} />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{lesson.title}</p>
                      <p className="text-sm text-muted tabular-nums">
                        {!started ? (
                          !skipped && <Trans>Not started</Trans>
                        ) : pct === null ? (
                          <Trans>
                            {done}/{lesson.skills.length} skills mastered
                          </Trans>
                        ) : (
                          <Trans>
                            {done}/{lesson.skills.length} skills mastered · {pct}% right recently
                          </Trans>
                        )}
                      </p>
                      <div className="mt-3 flex gap-2">
                        <Link to="/learn/$lessonId" params={{ lessonId: id }} className={`${btn} bg-raised ring-1 ring-line hover:bg-line`}>
                          <Trans>Learn</Trans>
                          <span className="sr-only">: {lesson.title}</span>
                        </Link>
                        {/* An unread lesson starts on its theory page, as from Today. */}
                        {loaded &&
                          lesson.exercises.length > 0 &&
                          (isLessonSeen(lesson, seen, practiced) ? (
                            <Link to="/practice/$lessonId" params={{ lessonId: id }} className={`${btn} bg-accent text-on-accent`}>
                              <Trans>Practice</Trans>
                              <span className="sr-only">: {lesson.title}</span>
                            </Link>
                          ) : (
                            <Link to="/learn/$lessonId" params={{ lessonId: id }} className={`${btn} bg-accent text-on-accent`}>
                              <Trans>Start lesson</Trans>
                              <span className="sr-only">: {lesson.title}</span>
                            </Link>
                          ))}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </section>
  );
}

export const Route = createLazyRoute('/_app/learn')({ component: Learn });
