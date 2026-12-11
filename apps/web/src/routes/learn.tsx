// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { Trans, useLingui } from '@lingui/react/macro';
import { localDay, MASTERY_DAYS } from '@tonic/engine';
import { createLazyRoute, Link } from '@tanstack/react-router';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { MasteryRing } from '../components/MasteryRing';
import { useSession } from '../lib/auth';
import { content } from '../practice/usePracticeSession';
import { seenLessons } from '../progress/seen';
import { isLessonDone, testedOutCourses, testOutTemplates } from '../progress/testOut';
import { isMastered, nextLessonId, skillProgress, useMastery } from '../progress/useMastery';
import { useTitle } from '../lib/title';

const MIN_TRIALS = 5; // fewer answers than this swing the percentage too much to mean anything
const btn = 'inline-flex h-11 items-center rounded-full px-5 text-sm font-medium transition-transform duration-[var(--dur-fast)] active:scale-95';

/** Courses fold (the one with the next lesson starts open); each lesson card is one link, to its page. */
function Learn() {
  const { t } = useLingui();
  useTitle(t`Learn`);
  const { mastery, practiced, attempts, loaded } = useMastery();
  const seen = seenLessons(useSession().data?.user.id ?? '');
  const testedOut = useMemo(() => testedOutCourses(attempts), [attempts]);
  const answeredTemplates = useMemo(() => new Set(attempts.map((a) => a.templateId)), [attempts]);
  // Skills answered today: today already counts as one of a passed skill's days, so the next can only come tomorrow.
  const answeredToday = useMemo(() => {
    const tz = new Date().getTimezoneOffset();
    const today = localDay(Date.now(), tz);
    return new Set(attempts.filter((a) => localDay(Date.parse(a.clientTs), tz) === today).flatMap((a) => a.skillIds));
  }, [attempts]);
  // None once every lesson is done: nothing is up next, and no course opens by itself.
  const allDone = content.lessons.every((l) => isLessonDone(l, mastery, seen, testedOut, practiced));
  const next = loaded && !allDone ? nextLessonId(mastery, seen, testedOut, practiced) : null;
  // Courses opened or closed by hand; the rest follow the next lesson.
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  return (
    <section className="pt-6 lg:pt-0">
      <h1 className="text-4xl font-semibold tracking-tight">
        <Trans>Learn</Trans>
      </h1>
      {content.courses.map((course) => {
        const skipped = testedOut.has(course.id);
        const lessons = course.lessons.map((id) => content.lessons.find((l) => l.id === id)!).filter(Boolean);
        const done = lessons.filter((l) => isLessonDone(l, mastery, seen, testedOut, practiced)).length;
        const open = toggled[course.id] ?? (next !== null && course.lessons.includes(next));
        // Worth offering while some lesson is still to do and the course has questions to ask.
        const canTestOut = loaded && !skipped && testOutTemplates(course.id).length > 0 && done < lessons.length;
        const panel = `course-${course.id}`;
        return (
          <section key={course.id} className="mt-6">
            <h2>
              <button
                type="button"
                aria-expanded={open}
                aria-controls={panel}
                onClick={() => setToggled((s) => ({ ...s, [course.id]: !open }))}
                className="flex min-h-11 w-full items-center gap-3 rounded-xl py-2 text-left focus-visible:outline-2 focus-visible:outline-ring"
              >
                <span className="flex-1 text-xl font-semibold tracking-tight">{course.title}</span>
                {loaded && (
                  <span className="text-sm text-muted tabular-nums">
                    <Trans>
                      {done} of {lessons.length} done
                    </Trans>
                  </span>
                )}
                <ChevronDown aria-hidden className={`size-5 shrink-0 text-muted transition-transform duration-[var(--dur-fast)] ${open ? 'rotate-180' : ''}`} />
              </button>
            </h2>
            <div id={panel} hidden={!open}>
              <p className="text-muted">{course.summary}</p>
              {skipped && (
                <p className="mt-2 text-sm font-medium">
                  <Trans>Skipped ahead</Trans>
                </p>
              )}
              {canTestOut && (
                <Link
                  to="/test-out/$courseId"
                  params={{ courseId: course.id }}
                  aria-label={t`Skip ahead: ${course.title}`}
                  className={`${btn} mt-3 bg-raised ring-1 ring-line hover:bg-line`}
                >
                  <Trans>Skip ahead</Trans>
                </Link>
              )}
              <ul className="mt-4 grid gap-3">
                {lessons.map((lesson) => {
                  const mastered = lesson.skills.filter((s) => isMastered(mastery, s)).length;
                  // Its own templates' answers, test-outs included; until then the ring stays empty too, even when its skills are shared.
                  const answered = lesson.exercises.some((t) => answeredTemplates.has(t));
                  const trials = lesson.skills.map((s) => mastery.get(s)).filter((m) => m && m.trials >= MIN_TRIALS);
                  const pct = trials.length ? Math.round((trials.reduce((n, m) => n + m!.accuracy, 0) / trials.length) * 100) : null;
                  const done = isLessonDone(lesson, mastery, seen, testedOut, practiced);
                  // Passed but not yet answered on enough days: a nearly full ring, not a full one.
                  const progress = done && (mastered === lesson.skills.length || skipped)
                    ? 1
                    : !answered || !lesson.skills.length
                      ? 0
                      : lesson.skills.reduce((n, s) => n + skillProgress(mastery.get(s)), 0) / lesson.skills.length;
                  const isNext = lesson.id === next;
                  // Passed, not yet mastered: the fewest days among the skills still short of MASTERY_DAYS.
                  const short = lesson.skills.filter((s) => !isMastered(mastery, s));
                  const days = Math.min(...short.map((s) => mastery.get(s)?.days ?? 0));
                  const doneToday = short.every((s) => answeredToday.has(s));
                  return (
                    <li
                      key={lesson.id}
                      className={`relative flex items-center gap-4 rounded-2xl bg-surface p-4 transition-colors duration-[var(--dur-fast)] hover:bg-raised has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring ${isNext ? 'ring-2 ring-accent' : 'ring-1 ring-line'}`}
                    >
                      <MasteryRing
                        mastered={mastered}
                        total={lesson.skills.length}
                        progress={progress}
                        label={lesson.skills.length ? undefined : seen.has(lesson.id) ? t`Read` : t`Not read yet`}
                      />
                      <div className="min-w-0 flex-1">
                        {isNext && (
                          <p className="text-xs font-semibold tracking-wide text-accent uppercase">
                            <Trans>Up next</Trans>
                          </p>
                        )}
                        <h3 className="font-medium">
                          {/* The whole card is this one link. */}
                          <Link to="/learn/$lessonId" params={{ lessonId: lesson.id }} className="outline-none after:absolute after:inset-0 after:rounded-2xl">
                            {lesson.title}
                          </Link>
                        </h3>
                        <p className="text-sm text-muted tabular-nums">
                          {!lesson.exercises.length ? (
                            seen.has(lesson.id) ? <Trans>Read</Trans> : !skipped && <Trans>Not started</Trans>
                          ) : !answered ? (
                            !skipped && <Trans>Not started</Trans>
                          ) : done && lesson.skills.length && !skipped ? (
                            mastered === lesson.skills.length ? (
                              <Trans>Mastered</Trans>
                            ) : (
                              doneToday ? (
                                <Trans>
                                  Passed · practised on {days} of {MASTERY_DAYS} days to master it · next one tomorrow
                                </Trans>
                              ) : (
                                <Trans>
                                  Passed · practised on {days} of {MASTERY_DAYS} days to master it · practise it today
                                </Trans>
                              )
                            )
                          ) : pct === null ? (
                            <Trans>Practised</Trans>
                          ) : (
                            <Trans>Practised · {pct}% right recently</Trans>
                          )}
                        </p>
                      </div>
                      <ChevronRight aria-hidden className="size-5 shrink-0 text-muted" />
                    </li>
                  );
                })}
              </ul>
            </div>
          </section>
        );
      })}
    </section>
  );
}

export const Route = createLazyRoute('/_app/learn')({ component: Learn });
