// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { Trans, useLingui } from '@lingui/react/macro';
import type { Lesson } from '@tonic/content';
import type { LessonProgress } from '../progress/lessonProgress';
import { MasteryRing } from './MasteryRing';

/** A lesson's ring, named by its step ("Read" / "Not read yet" for a theory-only lesson). */
export function LessonRing({ lesson, p }: { lesson: Lesson; p: LessonProgress }) {
  const { t } = useLingui();
  const { step } = p;
  // A quarter once practising, half once passed, three quarters after the first re-test, full when mastered or done.
  const fill = step === 'mastered' || step === 'done' ? 1 : step === 'passed' ? (p.retestsDone ? 0.75 : 0.5) : step === 'practising' ? 0.25 : 0;
  const label = !lesson.exercises.length
    ? step === 'done' ? t`Read` : t`Not read yet`
    : step === 'not-started' ? t`Not started` : step === 'practising' ? t`Practising` : step === 'passed' ? t`Passed` : step === 'mastered' ? t`Mastered` : t`Done`;
  return <MasteryRing mastered={0} total={0} progress={fill} label={label} />;
}

/** The line under a lesson's title, agreeing with its ring. */
export function LessonStatusLine({ lesson, p }: { lesson: Lesson; p: LessonProgress }) {
  const { i18n } = useLingui();
  const { step } = p;
  const weekday = p.nextDay !== null ? i18n.date(new Date(p.nextDay * 86_400_000), { weekday: 'long', timeZone: 'UTC' }) : '';
  return (
    <p className="text-sm text-muted tabular-nums">
      {!lesson.exercises.length ? (
        step === 'done' ? <Trans>Read</Trans> : <Trans>Not read yet</Trans>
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
  );
}
