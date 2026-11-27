import { Trans } from '@lingui/react/macro';
import { createLazyRoute, Link } from '@tanstack/react-router';
import { useState } from 'react';
import { v7 } from 'uuid';
import { split, stageTimbres, type PlanItem } from '../practice/plan';
import { content } from '../practice/usePracticeSession';
import { courseTemplates, TEST_OUT_PASS, TEST_OUT_SIZE } from '../progress/testOut';
import { useMastery } from '../progress/useMastery';
import { FullScreen, PracticeRun } from './practice';

const shape = 'inline-flex h-11 items-center gap-2 rounded-full px-5 font-medium transition-transform duration-[var(--dur-fast)] active:scale-95';
const pill = `${shape} bg-raised ring-1 ring-line hover:bg-line`;

/** Skip a course: 20 questions from its templates; 90% right marks every lesson done (derived from the attempts). */
function TestOut() {
  const { courseId } = Route.useParams();
  const course = content.courses.find((c) => c.id === courseId);
  // shortcut: every kind grades itself today; once one can self-grade (null), leave its templates out here.
  const templates = courseTemplates(courseId);
  const { attempts, loaded } = useMastery();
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
  if (!loaded) return null;
  const title = course.title;
  const firstLesson = course.lessons[0]!;
  if (run)
    return (
      <PracticeRun
        plan={run.items}
        testOut={run.id}
        summary={(right, total) => (
          <section className="grid flex-1 place-content-center justify-items-center gap-5 text-center">
            {right / total >= TEST_OUT_PASS ? (
              <>
                <p className="text-xl font-semibold text-balance">
                  <Trans>Passed: {title} is done</Trans>
                </p>
                <Link to="/learn" className={pill}>
                  <Trans>Back to Learn</Trans>
                </Link>
              </>
            ) : (
              <>
                <p className="text-xl font-semibold text-balance">
                  <Trans>
                    {right} of {total}: not quite. The lessons are waiting.
                  </Trans>
                </p>
                <Link to="/learn/$lessonId" params={{ lessonId: firstLesson }} className={pill}>
                  <Trans>Go to the first lesson</Trans>
                </Link>
              </>
            )}
          </section>
        )}
      />
    );
  const size = TEST_OUT_SIZE;
  const pass = Math.ceil(TEST_OUT_SIZE * TEST_OUT_PASS);
  return (
    <section className="grid flex-1 place-content-center justify-items-center gap-5 text-center">
      <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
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
