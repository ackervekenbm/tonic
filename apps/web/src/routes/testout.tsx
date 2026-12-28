// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { plural } from '@lingui/core/macro';
import { Trans, useLingui } from '@lingui/react/macro';
import { createLazyRoute, Link } from '@tanstack/react-router';
import { useState } from 'react';
import { v7 } from 'uuid';
import { Loading } from '../components/Loading';
import { split, stageTimbres, type PlanItem } from '../practice/plan';
import { content } from '../practice/usePracticeSession';
import { TEST_OUT_PASS, TEST_OUT_SIZE, testedOutCourses, testOutTemplates } from '../progress/testOut';
import { useProgress } from '../progress/useProgress';
import { FullScreen, PracticeRun } from './practice';
import { useTitle } from '../lib/title';
import { pill } from '../lib/ui';

const shape = 'inline-flex h-11 items-center gap-2 rounded-full px-5 font-medium transition-transform duration-[var(--dur-fast)] active:scale-95';
// React's autoFocus skips links; a stable ref callback focuses once, on mount.
const focus = (el: HTMLElement | null) => el?.focus();

/** Skip a course: 20 questions from its templates; 90% right marks every lesson done (derived from the attempts). */
function TestOut() {
  const { courseId } = Route.useParams();
  const course = content.courses.find((c) => c.id === courseId);
  const { t } = useLingui();
  const templates = testOutTemplates(courseId);
  useTitle(course && templates.length ? t`Skip ahead: ${course.title}` : t`Not found`);
  const { attempts, loaded } = useProgress();
  // One id per run, made when it starts; its attempts carry it as params.testOut.
  const [run, setRun] = useState<{ id: string; items: PlanItem[] }>();
  if (!course || !templates.length)
    return (
      <div className="grid flex-1 place-content-center justify-items-center gap-5 text-center">
        <p className="text-xl font-semibold">
          <Trans>We couldn't find that course.</Trans>
        </p>
        <Link to="/learn" className={pill}>
          <Trans>Back to Learn</Trans>
        </Link>
      </div>
    );
  if (!loaded) return <Loading />;
  const title = course.title;
  const firstLesson = course.lessons[0]!;
  if (run)
    return (
      <PracticeRun
        plan={run.items}
        testOut={run.id}
        summary={({ right, total, missed }) => {
          // Each miss goes to the course's first lesson with that template.
          const lessons = course.lessons.map((id) => content.lessons.find((l) => l.id === id)!).filter(Boolean);
          const wrong = lessons
            .map((l) => ({ lesson: l, n: missed.filter((t) => lessons.find((m) => m.exercises.includes(t)) === l).length }))
            .filter((w) => w.n > 0);
          const firstWrong = wrong[0]?.lesson.id ?? firstLesson;
          return (
            <section className="grid flex-1 place-content-center justify-items-center gap-5 text-center">
              {right / total >= TEST_OUT_PASS ? (
                <>
                  <h1 className="text-xl font-semibold text-balance">
                    <Trans>Passed: {title} is done</Trans>
                  </h1>
                  <Link to="/learn" ref={focus} className={pill}>
                    <Trans>Back to Learn</Trans>
                  </Link>
                </>
              ) : (
                <>
                  <h1 className="text-xl font-semibold text-balance">
                    <Trans>
                      {right} of {total}: not quite. The lessons are waiting.
                    </Trans>
                  </h1>
                  {wrong.length > 0 && (
                    <div className="grid gap-2">
                      <h2 className="text-muted">
                        <Trans>Where it went wrong</Trans>
                      </h2>
                      <ul className="grid gap-1">
                        {wrong.map(({ lesson, n }) => (
                          <li key={lesson.id}>
                            {/* One name, so no stray space before the comma from the spans' layout. */}
                            <Link
                              to="/learn/$lessonId"
                              params={{ lessonId: lesson.id }}
                              aria-label={`${lesson.title}, ${plural(n, { one: '# wrong', other: '# wrong' })}`}
                              className="inline-block py-2.5 underline underline-offset-2"
                            >
                              {lesson.title}
                              <span className="ml-1.5 inline-block text-muted">{plural(n, { one: '# wrong', other: '# wrong' })}</span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <Link to="/learn/$lessonId" params={{ lessonId: firstWrong }} ref={focus} className={pill}>
                    {firstWrong === firstLesson ? <Trans>Go to the first lesson</Trans> : <Trans>Start with {wrong[0]!.lesson.title}</Trans>}
                  </Link>
                </>
              )}
            </section>
          );
        }}
      />
    );
  // Checked only before a run: the run's own pass must not replace its summary.
  if (testedOutCourses(attempts).has(courseId))
    return (
      <div className="grid flex-1 place-content-center justify-items-center gap-5 text-center">
        <p className="text-xl font-semibold">
          <Trans>{title} is already done.</Trans>
        </p>
        <Link to="/learn" ref={focus} className={pill}>
          <Trans>Back to Learn</Trans>
        </Link>
      </div>
    );
  const size = TEST_OUT_SIZE;
  const pass = Math.ceil(TEST_OUT_SIZE * TEST_OUT_PASS);
  return (
    <section className="grid flex-1 place-content-center justify-items-center gap-5 text-center">
      <h1 className="text-3xl font-semibold tracking-tight text-balance">
        <Trans>Skip ahead: {title}</Trans>
      </h1>
      <p id="test-out-intro" className="max-w-md text-lg text-balance">
        <Trans>
          Already know this? Answer {size} questions from this course. Get {pass} right and the whole course is marked done. You can always open its lessons later.
        </Trans>
      </p>
      <div className="flex gap-3">
        <Link to="/learn" className={pill}>
          <Trans>Not now</Trans>
        </Link>
        <button
          type="button"
          autoFocus
          aria-describedby="test-out-intro"
          onClick={() => setRun({ id: v7(), items: stageTimbres(content, split(templates, TEST_OUT_SIZE), attempts) })}
          className={`${shape} bg-accent text-on-accent`}
        >
          <Trans>Start</Trans>
        </button>
      </div>
    </section>
  );
}

export const Route = createLazyRoute('/_app/test-out/$courseId')({
  component: () => (
    <FullScreen>
      <TestOut />
    </FullScreen>
  ),
});
