// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { plural } from '@lingui/core/macro';
import { Trans, useLingui } from '@lingui/react/macro';
import { createLazyRoute, Link } from '@tanstack/react-router';
import { localDay, MASTERY_DAYS, practiceDays, weekDays } from '@tonic/engine';
import { useMemo, useState } from 'react';
import { skillDegree } from '../lib/degree';
import { useSession } from '../lib/auth';
import { content, findLesson } from '../practice/usePracticeSession';
import { todayPlan } from '../practice/plan';
import { getWeeklyGoal, hasWeeklyGoal, setWeeklyGoal } from '../progress/goal';
import { isLessonSeen, seenLessons } from '../progress/seen';
import { courseTemplates, testedOutCourses, testOutTemplates } from '../progress/testOut';
import { isMastered, nextLessonId, useMastery } from '../progress/useMastery';
import { useTitle } from '../lib/title';

const list = new Intl.ListFormat('en', { style: 'long', type: 'conjunction' });
/** The part of the day on the device's clock: night 0–5 h, morning 5–12 h, afternoon 12–18 h, evening 18–24 h. */
export const greeting = (now: Date): 'night' | 'morning' | 'afternoon' | 'evening' => {
  const h = now.getHours();
  return h < 5 ? 'night' : h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening';
};

const titleOf = (skill: string) => content.skills.find((s) => s.id === skill)?.title ?? skill;

function Today() {
  const { mastery, practiced, attempts, loaded } = useMastery();
  const [, setAsked] = useState(false); // re-render after the goal is chosen
  const { i18n, t } = useLingui();
  useTitle(t`Today`);
  const dayInitial = new Intl.DateTimeFormat(i18n.locale, { weekday: 'narrow', timeZone: 'UTC' });
  const user = useSession().data?.user;
  const userId = user?.id ?? '';
  const name = user?.name?.trim().split(/\s+/)[0] ?? '';
  const part = greeting(new Date());
  const hello = name
    ? { night: t`Up late, ${name}?`, morning: t`Good morning, ${name}.`, afternoon: t`Good afternoon, ${name}.`, evening: t`Good evening, ${name}.` }[part]
    : { night: t`Up late?`, morning: t`Good morning.`, afternoon: t`Good afternoon.`, evening: t`Good evening.` }[part];
  const seenSet = seenLessons(userId);
  const testedOut = useMemo(() => testedOutCourses(attempts), [attempts]);
  const lessonId = nextLessonId(mastery, seenSet, testedOut, practiced);
  const tz = new Date().getTimezoneOffset();
  const today = localDay(Date.now(), tz);
  const plan = useMemo(() => todayPlan(content, attempts, today, tz, seenLessons(userId), testedOut), [attempts, today, tz, userId, testedOut]);
  const target = findLesson(plan.newLessonId ?? lessonId);
  const seen = !target || isLessonSeen(target, seenSet, practiced); // an unread lesson starts on its page
  const newLesson = plan.newLessonId ? findLesson(plan.newLessonId) : undefined;
  const days = useMemo(() => practiceDays(attempts, tz), [attempts, tz]);
  const week = weekDays(today).map((d) => days.has(d));
  const done = week.filter(Boolean).length;
  const goal = getWeeklyGoal(userId);
  const askGoal = attempts.length > 0 && !hasWeeklyGoal(userId);
  // Until the first answer is logged: what Tonic teaches and how a lesson goes, and one way in. Nothing to count yet.
  const welcome = loaded && attempts.length === 0;
  const nextSkill = findLesson(lessonId)?.skills.find((s) => !isMastered(mastery, s));
  const nextDegree = nextSkill && skillDegree(nextSkill);
  const nextTitle = nextSkill && titleOf(nextSkill);
  const nextTrials = Math.min(20, mastery.get(nextSkill ?? '')?.trials ?? 0);
  const nextDays = Math.min(MASTERY_DAYS, mastery.get(nextSkill ?? '')?.days ?? 0);
  // Review Focus 1: someone already practising a later course likely knows the one the next lesson is in.
  const courseAt = content.courses.findIndex((c) => c.lessons.includes(lessonId));
  const skipCourse = content.courses[courseAt];
  const offerTestOut =
    !!skipCourse && testOutTemplates(skipCourse.id).length > 0 && content.courses.slice(courseAt + 1).some((c) => courseTemplates(c.id).some((t) => practiced.has(t)));
  const skipTitle = skipCourse?.title;
  const btn = 'mt-10 inline-flex h-14 items-center rounded-full bg-accent px-8 text-lg font-semibold text-on-accent transition-transform duration-[var(--dur-fast)] active:scale-[0.98]';
  // One line per lesson whose skills are all mastered: its degrees ("degree.5.major" -> 5, "degree.3.minor" -> ♭3), or
  // other skills by their titles ("Tell major from minor" -> "You can tell major from minor.").
  // Abilities an earlier lesson's line already gave (shared chord skills) are not said again.
  const said = new Set<string>();
  const lines = content.lessons
    .filter((l) => l.skills.length && l.skills.every((s) => isMastered(mastery, s)))
    .map((l) => {
      // A mode lesson has degrees and a pair skill: "hear degrees … in Mixolydian, and tell major from Mixolydian".
      const degreeSkills = l.skills.filter((s) => skillDegree(s) !== null);
      const ability = (s: string) => titleOf(s).replace(/^./, (c) => c.toLowerCase());
      const others = l.skills.filter((s) => skillDegree(s) === null && !said.has(s));
      others.forEach((s) => said.add(s));
      return {
        id: l.id,
        skills: [...l.skills].sort().join(),
        mode: degreeSkills[0]?.split('.')[2],
        degrees: degreeSkills.length ? list.format(degreeSkills.map((s) => skillDegree(s)!)) : null,
        abilities: list.format(others.map(ability)),
      };
    })
    // Lessons sharing their skills (two major-or-minor lessons, 1-3-5 and its hum) say it once; nothing new, no line.
    .filter((l, i, ls) => ls.findIndex((m) => m.skills === l.skills) === i && (l.degrees || l.abilities));
  return (
    <section className="pt-6 lg:pt-0">
      <p className="text-lg text-muted">{hello}</p>
      <h1 className="mt-2 text-4xl font-semibold tracking-tight text-balance lg:text-5xl">
        {welcome ? <Trans>Welcome to Tonic.</Trans> : <Trans>Ready when you are.</Trans>}
      </h1>
      {welcome && (
        <div className="mt-4 grid max-w-prose gap-3 text-lg text-muted">
          <p>
            <Trans>
              Tonic trains your ear to hear home, the note a key settles on, and every other note by where it sits from home, in any key. You start
              with the notes and the keyboard.
            </Trans>
          </p>
          <p>
            <Trans>Each lesson begins with a short explanation you can listen to, then a warm-up that doesn't count, then practice.</Trans>
          </p>
          {target && <p className="mt-6 font-medium text-fg">{t`First lesson: ${target.title}`}</p>}
        </div>
      )}
      {loaded &&
        (plan.items.length > 0 ? (
          <Link to="/session" className={welcome ? btn.replace('mt-10', 'mt-3') : btn}>
            {welcome ? <Trans>Continue the first lesson</Trans> : <Trans>Start practice</Trans>}
          </Link>
        ) : (
          <Link to={seen ? '/practice/$lessonId' : '/learn/$lessonId'} params={{ lessonId: target?.id ?? lessonId }} className={welcome ? btn.replace('mt-10', 'mt-3') : btn}>
            {!welcome ? <Trans>Start practice</Trans> : seen ? <Trans>Continue the first lesson</Trans> : <Trans>Start the first lesson</Trans>}
          </Link>
        ))}
      {loaded && !welcome && plan.items.length > 0 && newLesson && (
        <p className="mt-2">
          <Link to="/learn/$lessonId" params={{ lessonId: newLesson.id }} className="inline-flex min-h-11 items-center text-muted underline">
            <Trans>Next lesson: {newLesson.title}</Trans>
          </Link>
        </p>
      )}
      {loaded && offerTestOut && (
        <p className="mt-2">
          <Link to="/test-out/$courseId" params={{ courseId: skipCourse.id }} className="inline-flex min-h-11 items-center text-muted underline">
            <Trans>Already know {skipTitle}? Skip ahead</Trans>
          </Link>
        </p>
      )}
      {loaded && askGoal && (
        <div className="mt-10 rounded-2xl border border-line p-4">
          <p id="goal-q" className="font-medium">
            <Trans>How many days a week do you want to practise?</Trans>
          </p>
          <div role="group" aria-labelledby="goal-q" className="mt-3 flex gap-2">
            {[3, 4, 5, 7].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => {
                  setWeeklyGoal(userId, n);
                  setAsked(true);
                }}
                className="h-11 w-11 rounded-full border border-line font-semibold"
              >
                {n}
              </button>
            ))}
          </div>
        </div>
      )}
      {loaded && !welcome && (
        <div className="mt-10">
          <p className="font-medium">
            {/* No target until one is chosen. */}
            {hasWeeklyGoal(userId) ? <Trans>{done} of {goal} days this week</Trans> : plural(done, { one: 'Practised # day this week', other: 'Practised # days this week' })}
          </p>
          <div role="img" aria-label={t`Practised ${done} of 7 days this week`} className="mt-2 flex gap-2">
            {week.map((on, i) => (
              <span key={i} aria-hidden="true" className="grid w-5 justify-items-center gap-1 text-xs text-muted">
                <span className={`size-4 rounded-full border border-accent ${on ? 'bg-accent' : ''}`} />
                {dayInitial.format(weekDays(today)[i]! * 86_400_000)}
              </span>
            ))}
          </div>
        </div>
      )}
      {loaded && !welcome && nextSkill && (
        <div className="mt-6 text-muted">
          <p>
            {nextDegree ? (
              <Trans>
                Next: master degree {nextDegree} — {nextTrials} of 20 answers, {nextDays} of {MASTERY_DAYS} days
              </Trans>
            ) : (
              <Trans>
                Next: {nextTitle} — {nextTrials} of 20 answers, {nextDays} of {MASTERY_DAYS} days
              </Trans>
            )}
          </p>
          {/* What mastered means, said where the count is (issue #144). */}
          <p className="mt-1 text-sm">
            <Trans>Mastered takes 20 recent answers, 9 in 10 right, and practice on {MASTERY_DAYS} different days.</Trans>
          </p>
        </div>
      )}
      {lines.length > 0 && (
        <ul className="mt-10 grid gap-2 text-muted">
          {lines.map((l) => (
            <li key={l.id}>
              {!l.degrees ? (
                <Trans>You can {l.abilities}.</Trans>
              ) : l.mode === 'minor' ? (
                <Trans>You can hear degrees {l.degrees} in minor keys.</Trans>
              ) : l.mode === 'mixolydian' ? (
                l.abilities ? <Trans>You can hear degrees {l.degrees} in Mixolydian, and {l.abilities}.</Trans> : <Trans>You can hear degrees {l.degrees} in Mixolydian.</Trans>
              ) : l.mode === 'dorian' ? (
                l.abilities ? <Trans>You can hear degrees {l.degrees} in Dorian, and {l.abilities}.</Trans> : <Trans>You can hear degrees {l.degrees} in Dorian.</Trans>
              ) : (
                <Trans>You can hear degrees {l.degrees} in any key.</Trans>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export const Route = createLazyRoute('/_app/')({ component: Today });
