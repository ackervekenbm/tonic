import { Trans, useLingui } from '@lingui/react/macro';
import { createLazyRoute, Link } from '@tanstack/react-router';
import { masteryOf, noteName, type DegreeIdQuestion, type Mastery } from '@tonic/engine';
import type { AttemptRecord } from '@tonic/shared';
import { Award, Check, House, RotateCcw, X } from 'lucide-react';
import { domAnimation, LazyMotion, m, MotionConfig } from 'motion/react';
import { useEffect, useState, type PointerEvent, type MouseEvent } from 'react';
import { AnswerPad } from '../components/AnswerPad';
import { DegreeBadge } from '../components/DegreeBadge';
import { useAttemptLog } from '../components/Shell';
import { SoundGate } from '../components/SoundGate';
import { audio } from '../lib/audio';
import { getNotation } from '../lib/notation';
import { useExplain } from '../practice/explain';
import { content, findLesson, usePracticeSession, type SkillResult } from '../practice/usePracticeSession';
import type { AttemptLog } from '../sync/outbox';

type Session = ReturnType<typeof usePracticeSession>;

const pill =
  'inline-flex h-11 items-center gap-2 rounded-full bg-raised px-5 font-medium ring-1 ring-line transition-transform duration-[var(--dur-fast)] hover:bg-line active:scale-95';

// Sound on pointerdown (no click delay), click only for keyboard; never bubbles into "tap anywhere".
const tap = (fn: () => void) => ({
  onPointerDown: (e: PointerEvent) => {
    e.stopPropagation();
    if (e.button === 0) fn();
  },
  onClick: (e: MouseEvent) => e.detail === 0 && fn(),
});

const keyName = (q: DegreeIdQuestion) =>
  noteName(q.tonicMidi, q.key, getNotation()).replace(/#/g, '♯').replace(/(?<=.)b/g, '♭');

function PracticePage() {
  const { lessonId } = Route.useParams();
  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user">
        <div className="fixed inset-0 z-30 flex flex-col overflow-y-auto bg-bg pt-[calc(var(--safe-top)+0.75rem)] pr-[calc(var(--safe-right)+1.25rem)] pb-[calc(var(--safe-bottom)+1.25rem)] pl-[calc(var(--safe-left)+1.25rem)]">
          <div className="mx-auto flex w-full max-w-xl flex-1 flex-col">
            {findLesson(lessonId) ? <Practice key={lessonId} lessonId={lessonId} /> : <NotFound />}
          </div>
        </div>
      </MotionConfig>
    </LazyMotion>
  );
}

function NotFound() {
  return (
    <div className="grid flex-1 place-content-center justify-items-center gap-5 text-center">
      <p className="text-xl font-semibold">
        <Trans>We couldn't find that lesson.</Trans>
      </p>
      <Link to="/learn" className={pill}>
        <Trans>Back to Learn</Trans>
      </Link>
    </div>
  );
}

function Practice({ lessonId }: { lessonId: string }) {
  const { t } = useLingui();
  const log = useAttemptLog();
  const s = usePracticeSession(lessonId, { engine: audio, log });
  // Attempts before this session, to tell which skills become mastered in it.
  const [before] = useState(() => log.all());
  const done = s.phase === 'summary' ? s.total : s.index + (s.phase === 'feedback' ? 1 : 0);
  return (
    <>
      <header className="flex items-center gap-4">
        <Link to="/learn" aria-label={t`End practice`} className="-ml-2 grid size-10 place-items-center rounded-full text-muted hover:text-fg">
          <X aria-hidden className="size-5" />
        </Link>
        <div
          role="progressbar"
          aria-label={t`Progress`}
          aria-valuemin={0}
          aria-valuemax={s.total}
          aria-valuenow={done}
          className="h-1.5 flex-1 overflow-hidden rounded-full bg-raised"
        >
          <div
            className="h-full origin-left rounded-full bg-accent transition-transform duration-[var(--dur-slow)] ease-[var(--ease-out)]"
            style={{ transform: `scaleX(${done / s.total})` }}
          />
        </div>
        <span aria-hidden className="w-12 text-right text-sm text-muted tabular-nums">
          {Math.min(s.index + 1, s.total)}/{s.total}
        </span>
      </header>
      {s.saveFailed && (
        <p role="alert" className="mt-3 text-center text-sm text-danger">
          <Trans>Some answers couldn't be saved on this device and won't count towards mastery.</Trans>
        </p>
      )}
      {s.phase === 'summary' ? (
        <Summary results={s.results} before={before} log={log} />
      ) : (
        <div className="mt-6 flex flex-1 flex-col">
          <SoundGate>
            <Player s={s} />
          </SoundGate>
        </div>
      )}
    </>
  );
}

function Player({ s }: { s: Session }) {
  const q = s.question;
  const feedback = s.phase === 'feedback';
  const answer = q.answer;
  const right = s.chosen === answer;
  const key = keyName(q);
  const explain = useExplain();
  return (
    // Tap anywhere to continue. Checks the rendered phase, so the tap that answered doesn't also advance.
    <div className="flex flex-1 flex-col" onPointerDown={() => feedback && s.next()}>
      <div className="flex flex-1 flex-col items-center justify-center gap-5 text-center">
        <div className="grid h-24 place-items-center">
          {feedback && (
            <m.div
              key={s.lit ?? 'rest'}
              initial={{ scale: 0.85, opacity: 0.5 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
            >
              <DegreeBadge degree={Number(s.lit ?? q.answer) as Parameters<typeof DegreeBadge>[0]['degree']} size="lg" />
            </m.div>
          )}
        </div>
        <p role="status" className="min-h-16 text-2xl font-semibold tracking-tight text-balance">
          {s.phase === 'listening' && (
            <span className="font-medium text-muted">
              <Trans>Listen…</Trans>
            </span>
          )}
          {s.phase === 'answering' && <Trans>Which degree was it?</Trans>}
          {feedback && (
            <span className="flex flex-col items-center gap-1">
              <span className="flex items-center gap-2">
                {right ? (
                  <>
                    <Check aria-hidden className="size-6 text-accent" strokeWidth={3} />
                    <Trans>Correct</Trans>
                  </>
                ) : (
                  <>
                    <X aria-hidden className="size-6 text-danger" strokeWidth={3} />
                    <Trans>Not quite: it was {answer}</Trans>
                  </>
                )}
              </span>
              <span className="text-base font-normal">{explain(answer)}</span>
              <span className="text-base font-normal text-muted">
                <Trans>Key: {key} major</Trans>
              </span>
            </span>
          )}
        </p>
      </div>

      <div className="mb-4 flex items-center justify-center gap-3">
        <button type="button" className={pill} disabled={s.phase === 'listening'} {...tap(s.replay)}>
          <RotateCcw aria-hidden className="size-4" />
          <Trans>Replay</Trans>
        </button>
        <button type="button" className={pill} {...tap(s.playTonic)}>
          <House aria-hidden className="size-4" />
          <Trans>Play tonic</Trans>
        </button>
      </div>

      <AnswerPad
        choices={q.choices}
        onAnswer={(d) => s.answer(d, true)}
        onReplay={s.replay}
        onTonic={s.playTonic}
        disabled={s.phase !== 'answering'}
        sound={q}
        correct={feedback ? q.answer : undefined}
        chosen={s.chosen ?? undefined}
        lit={s.lit}
      />

      <div className="mt-4 grid h-11 place-items-center">
        {feedback && (
          <button type="button" autoFocus onClick={s.next} className="text-sm font-medium text-muted">
            <Trans>Tap anywhere to continue</Trans>
          </button>
        )}
      </div>
    </div>
  );
}

type Status = Record<string, { mastery: Mastery; newly: boolean }>;

function Summary({ results, before, log }: { results: SkillResult[]; before: Promise<AttemptRecord[]>; log: AttemptLog }) {
  const [status, setStatus] = useState<Status | null>(null);
  useEffect(() => {
    let live = true;
    // IndexedDB runs transactions in order, so all() sees every attempt added during the session.
    void Promise.all([before, log.all()]).then(([was, now]) => {
      if (!live) return;
      const entries = results.map(({ skillId }) => {
        const mastery = masteryOf(now, skillId);
        return [skillId, { mastery, newly: mastery.mastered && !masteryOf(was, skillId).mastered }] as const;
      });
      setStatus(Object.fromEntries(entries));
    }, (err: unknown) => console.error('mastery unavailable', err));
    return () => void (live = false);
    // Results are final once the summary shows; read them once.
  }, [before, log]);

  const celebrate = status && Object.values(status).some((s) => s.newly);
  return (
    <section className="mt-10 flex flex-1 flex-col">
      <h1 className="text-3xl font-semibold tracking-tight">
        {celebrate ? <Trans>New skill mastered!</Trans> : <Trans>Session complete</Trans>}
      </h1>
      <ul className="mt-8 grid gap-3">
        {results.map((r) => (
          <SkillRow key={r.skillId} result={r} status={status?.[r.skillId]} />
        ))}
      </ul>
      <Link to="/learn" className={`${pill} mt-10 self-center`}>
        <Trans>Back to Learn</Trans>
      </Link>
    </section>
  );
}

function SkillRow({ result: { skillId, correct, total }, status }: { result: SkillResult; status?: Status[string] }) {
  const title = content.skills.find((k) => k.id === skillId)?.title ?? skillId;
  const pct = Math.round((status?.mastery.accuracy ?? 0) * 100);
  const trials = status?.mastery.trials ?? 0;
  return (
    <li className="flex items-center gap-4 rounded-2xl bg-surface p-4 ring-1 ring-line">
      <div className="min-w-0 flex-1">
        <p className="font-medium">{title}</p>
        <p className="text-sm text-muted tabular-nums">
          <Trans>
            {correct} of {total} correct this session
          </Trans>
        </p>
      </div>
      {status?.mastery.mastered ? (
        // The only spring in the app: a skill newly mastered.
        <m.span
          initial={status.newly ? { scale: 0.5, opacity: 0 } : false}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 420, damping: 16 }}
          className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-sm font-semibold text-on-accent"
        >
          <Award aria-hidden className="size-4" />
          <Trans>Mastered</Trans>
        </m.span>
      ) : (
        status && (
          <span className="text-right text-sm text-muted tabular-nums">
            <Trans>
              Mastery {pct}% of last {trials}
            </Trans>
          </span>
        )
      )}
    </li>
  );
}

export const Route = createLazyRoute('/_app/practice/$lessonId')({ component: PracticePage });
