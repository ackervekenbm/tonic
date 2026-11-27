import { Trans } from '@lingui/react/macro';
import { createLazyRoute, Link } from '@tanstack/react-router';
import { useSession } from '../lib/auth';
import { content, findLesson } from '../practice/usePracticeSession';
import { isLessonSeen, seenLessons } from '../progress/seen';
import { isMastered, nextLessonId, useMastery } from '../progress/useMastery';

const list = new Intl.ListFormat('en', { style: 'long', type: 'conjunction' });

function Today() {
  const { mastery, practiced, loaded } = useMastery();
  const userId = useSession().data?.user.id ?? '';
  const lessonId = nextLessonId(mastery);
  const lesson = findLesson(lessonId);
  const seen = !lesson || isLessonSeen(lesson, seenLessons(userId), practiced);
  // One line per lesson whose skills are all mastered ("degree.5.major" -> 5).
  const lines = content.lessons
    .filter((l) => l.skills.every((s) => isMastered(mastery, s)))
    .map((l) => ({ id: l.id, degrees: list.format(l.skills.map((s) => s.split('.')[1]!)), n: l.skills.length }));
  return (
    <section className="pt-6 lg:pt-0">
      <p className="text-sm font-medium tracking-wide text-muted uppercase">
        <Trans>Today</Trans>
      </p>
      <h1 className="mt-2 text-4xl font-semibold tracking-tight text-balance lg:text-5xl">
        <Trans>Ready when you are.</Trans>
      </h1>
      {loaded && (
        <Link
          to={seen ? '/practice/$lessonId' : '/learn/$lessonId'}
          params={{ lessonId }}
          className="mt-10 inline-flex h-14 items-center rounded-full bg-accent px-8 text-lg font-semibold text-on-accent transition-transform duration-[var(--dur-fast)] active:scale-[0.98]"
        >
          {seen ? <Trans>Start practice</Trans> : practiced.size === 0 ? <Trans>Start your first lesson</Trans> : <Trans>Learn the next lesson</Trans>}
        </Link>
      )}
      {lines.length > 0 && (
        <ul className="mt-10 grid gap-2 text-muted">
          {lines.map((l) => (
            <li key={l.id}>
              <Trans>You can hear degrees {l.degrees} in any key.</Trans>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export const Route = createLazyRoute('/_app/')({ component: Today });
