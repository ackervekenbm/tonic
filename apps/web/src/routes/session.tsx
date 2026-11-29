// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { createLazyRoute, Navigate } from '@tanstack/react-router';
import { localDay } from '@tonic/engine';
import { useEffect, useState } from 'react';
import { useAttemptLog, useFirstPull } from '../components/Shell';
import { useSession } from '../lib/auth';
import { stageTimbres, todayPlan } from '../practice/plan';
import { content } from '../practice/usePracticeSession';
import { seenLessons } from '../progress/seen';
import { testedOutCourses } from '../progress/testOut';
import { FullScreen, PracticeRun } from './practice';

/** Today's session. Planned once, when the log is read after the first pull: its own attempts don't change it. */
function Session() {
  const log = useAttemptLog();
  const pulled = useFirstPull();
  const userId = useSession().data?.user.id ?? '';
  const [plan, setPlan] = useState<ReturnType<typeof todayPlan>>();
  useEffect(() => {
    if (!pulled) return;
    let live = true;
    const tz = new Date().getTimezoneOffset();
    const make = (attempts: Parameters<typeof todayPlan>[1]) =>
      live &&
      setPlan((p) => {
        if (p) return p;
        const plan = todayPlan(content, attempts, localDay(Date.now(), tz), tz, seenLessons(userId), testedOutCourses(attempts));
        return { ...plan, items: stageTimbres(content, plan.items, attempts) };
      });
    log.all().then(make, (err: unknown) => {
      console.error('attempts unavailable', err);
      make([]); // unknown progress: plan as a fresh start, which sends the learner to a lesson
    });
    return () => void (live = false);
  }, [log, pulled, userId]);
  if (!plan) return null;
  // Never an empty player: nothing to practise yet means a lesson to learn first.
  if (!plan.items.length)
    return plan.newLessonId ? <Navigate to="/learn/$lessonId" params={{ lessonId: plan.newLessonId }} replace /> : <Navigate to="/" replace />;
  return <PracticeRun plan={plan.items} home />;
}

export const Route = createLazyRoute('/_app/session')({
  component: () => (
    <FullScreen>
      <Session />
    </FullScreen>
  ),
});
