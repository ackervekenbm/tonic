// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { localDay } from '@tonic/engine';
import type { AttemptRecord } from '@tonic/shared';
import { useEffect, useMemo, useState } from 'react';
import { useAttemptLog, useFirstPull } from '../components/Shell';
import { useSession } from '../lib/auth';
import { content } from '../practice/usePracticeSession';
import { lessonProgress, runsOf, type LessonProgress, type Run } from './lessonProgress';
import { seenLessons } from './seen';
import { testedOutCourses } from './testOut';

export interface Progress {
  /** Each lesson's own progress, from its tagged runs. */
  lessons: Map<string, LessonProgress>;
  runs: Run[];
  /** The local day number; recomputed at midnight and when the app returns to the foreground. */
  today: number;
  attempts: AttemptRecord[];
  /** False until the log has been read after the first pull: empty sets before then mean "not known yet", not "none". */
  loaded: boolean;
}

/** The local day number, recomputed when the app returns to the foreground and at the next local midnight. */
export function useToday(): number {
  const [today, setToday] = useState(() => localDay(Date.now(), new Date().getTimezoneOffset()));
  useEffect(() => {
    const update = () => setToday(localDay(Date.now(), new Date().getTimezoneOffset()));
    const now = new Date();
    const timer = setTimeout(update, new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime() + 1000);
    document.addEventListener('visibilitychange', update);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, [today]);
  return today;
}

/** Each lesson's progress, recomputed from the device log whenever it changes. */
export function useProgress(): Progress {
  const log = useAttemptLog();
  // A new device's log is empty until the first pull lands; only a read after it counts as loaded.
  const pulled = useFirstPull();
  const userId = useSession().data?.user.id ?? '';
  const today = useToday();
  const [base, setProgress] = useState<Pick<Progress, 'attempts' | 'loaded'>>(() => ({ attempts: [], loaded: false }));
  useEffect(() => {
    let live = true;
    const load = () =>
      void log.all().then(
        (attempts) =>
          live &&
          setProgress({
            attempts,
            loaded: pulled,
          }),
        (err: unknown) => {
          console.error('progress unavailable', err);
          // Unknown progress still lets practice open (as a first visit) rather than wait forever.
          if (live) setProgress((p) => ({ ...p, loaded: pulled }));
        },
      );
    load();
    const off = log.subscribe(load);
    return () => {
      live = false;
      off();
    };
  }, [log, pulled]);
  const progress = useMemo(() => {
    const tz = new Date().getTimezoneOffset();
    const runs = runsOf(base.attempts, tz, content);
    const seen = seenLessons(userId);
    const out = testedOutCourses(base.attempts, content);
    const lessons = new Map(content.lessons.map((l) => [l.id, lessonProgress(l, runs, base.attempts, seen, out, today, content)]));
    return { ...base, today, runs, lessons };
  }, [base, userId, today]);
  return progress;
}
