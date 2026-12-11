// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { Trans, useLingui } from '@lingui/react/macro';
import { createLazyRoute, Link } from '@tanstack/react-router';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { MasteryRing } from '../components/MasteryRing';
import { content } from '../practice/usePracticeSession';
import { isPassed, nextLesson } from '../progress/lessonProgress';
import { testedOutCourses, testOutTemplates } from '../progress/testOut';
import { useProgress } from '../progress/useProgress';
import { useTitle } from '../lib/title';

const btn = 'inline-flex h-11 items-center rounded-full px-5 text-sm font-medium transition-transform duration-[var(--dur-fast)] active:scale-95';

/** Courses fold (the one with the next lesson starts open); each lesson card is one link, to its page. */
function Learn() {
  const { t, i18n } = useLingui();
  useTitle(t`Learn`);
  const { attempts, lessons: progress, loaded } = useProgress();
  const testedOut = useMemo(() => testedOutCourses(attempts), [attempts]);
  const nextId = nextLesson(content, progress).id;
  // None once every lesson is passed: nothing is up next, and no course opens by itself.
  const next = loaded && !isPassed(progress.get(nextId)!) ? nextId : null;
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
        const done = lessons.filter((l) => isPassed(progress.get(l.id)!)).length;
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
                  const p = progress.get(lesson.id)!;
                  const theory = !lesson.exercises.length;
                  const isNext = lesson.id === next;
                  const { step } = p;
                  const fill = step === 'mastered' || step === 'done' ? 1 : step === 'passed' ? (p.retestsDone ? 0.75 : 0.5) : step === 'practising' ? 0.25 : 0;
                  const label = theory ? (step === 'done' ? t`Read` : t`Not read yet`) : step === 'not-started' ? t`Not started` : step === 'practising' ? t`Practising` : step === 'passed' ? t`Passed` : step === 'mastered' ? t`Mastered` : t`Done`;
                  const weekday = p.nextDay !== null ? i18n.date(new Date(p.nextDay * 86_400_000), { weekday: 'long', timeZone: 'UTC' }) : '';
                  return (
                    <li
                      key={lesson.id}
                      className={`relative flex items-center gap-4 rounded-2xl bg-surface p-4 transition-colors duration-[var(--dur-fast)] hover:bg-raised has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring ${isNext ? 'ring-2 ring-accent' : 'ring-1 ring-line'}`}
                    >
                      <MasteryRing mastered={0} total={0} progress={fill} label={label} />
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
                          {theory ? (
                            step === 'done' ? <Trans>Read</Trans> : <Trans>Not started</Trans>
                          ) : step === 'not-started' ? (
                            <Trans>Not started</Trans>
                          ) : step === 'practising' ? (
                            p.recent ? <Trans>Practising · {p.recent.right} of your last {p.recent.of} right</Trans> : <Trans>Practising</Trans>
                          ) : step === 'done' ? (
                            <Trans>Done</Trans>
                          ) : step === 'mastered' ? (
                            p.due ? <Trans>Mastered · review due</Trans> : <Trans>Mastered</Trans>
                          ) : p.due ? (
                            <Trans>Passed · re-test due</Trans>
                          ) : p.retestsDone ? (
                            <Trans>
                              Passed · {p.retestsDone} of 2 re-tests done · next on {weekday}
                            </Trans>
                          ) : (
                            <Trans>Passed · re-test from tomorrow</Trans>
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
