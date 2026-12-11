// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { localDay, masteryOf, type Mastery } from '@tonic/engine';
import type { AttemptRecord } from '@tonic/shared';
import { useEffect, useMemo, useState } from 'react';
import { useAttemptLog, useFirstPull } from '../components/Shell';
import { useSession } from '../lib/auth';
import { content } from '../practice/usePracticeSession';
import { lessonProgress, runsOf, type LessonProgress, type Run } from './lessonProgress';
import { seenLessons } from './seen';
import { practicedTemplates, testedOutCourses } from './testOut';

export interface Progress {
  /** Each lesson's own progress, from its tagged runs. */
  lessons: Map<string, LessonProgress>;
  runs: Run[];
  // shortcut: removed in Tasks 5–6
  mastery: Map<string, Mastery>;
  /** Exercise templates with at least one attempt outside a test-out: a lesson is started when one of its own exercises is. */
  practiced: Set<string>;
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

/** Each lesson's progress and the skills' mastery, recomputed from the device log whenever it changes. */
export function useProgress(): Progress {
  const log = useAttemptLog();
  // A new device's log is empty until the first pull lands; only a read after it counts as loaded.
  const pulled = useFirstPull();
  const userId = useSession().data?.user.id ?? '';
  const today = useToday();
  const [base, setProgress] = useState<Omit<Progress, 'lessons' | 'runs'>>(() => ({ mastery: new Map(), practiced: new Set(), attempts: [], loaded: false }));
  useEffect(() => {
    let live = true;
    const load = () =>
      void log.all().then(
        (attempts) =>
          live &&
          setProgress({
            mastery: new Map(content.skills.map((s) => [s.id, masteryOf(attempts, s.id, s.mastery)])),
            practiced: practicedTemplates(attempts),
            attempts,
            loaded: pulled,
          }),
        (err: unknown) => {
          console.error('mastery unavailable', err);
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
    return { ...base, runs, lessons };
  }, [base, userId, today]);
  return progress;
}

/** How far a skill is towards mastery (mastery.ts: 20 answers at 90%), 0–1: answers so far times accuracy, under 1 until mastered. */
export const skillProgress = (m: Mastery | undefined): number =>
  !m ? 0 : m.mastered ? 1 : Math.min(0.95, (m.trials / 20) * Math.min(1, m.accuracy / 0.9));

export const isMastered = (m: Map<string, Mastery>, skillId: string) => m.get(skillId)?.mastered === true;
