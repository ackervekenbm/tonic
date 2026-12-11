// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { Trans, useLingui } from '@lingui/react/macro';
import { createLazyRoute, Link, Navigate, useNavigate } from '@tanstack/react-router';
import { counts, degreeLabel, generate, localDay, MASTERY_DAYS, MASTERY_KEYS, masteryOf, modulationNames, noteName, reviewOf, type Degree, type Key, type Mastery, type ModulationMove, type Question, modulationTarget } from '@tonic/engine';
import type { AttemptRecord } from '@tonic/shared';
import { Award, Check, House, RotateCcw, X } from 'lucide-react';
import { domAnimation, LazyMotion, m, MotionConfig } from 'motion/react';
import { useEffect, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from 'react';
import { isTyping } from '../components/AnswerPad';
import { DegreeBadge } from '../components/DegreeBadge';
import { Spoken } from '../components/Spoken';
import { useAttemptLog } from '../components/Shell';
import { SoundGate } from '../components/SoundGate';
import { ANSWER_UI, COACH, SOUND } from '../exercises/registry';
import { audio } from '../lib/audio';
import { getAnchor } from '../lib/anchor';
import { useSession } from '../lib/auth';
import { spellName } from '../lib/notation';
import { useTapOffset } from '../lib/tapOffset';
import { stageTimbres, todayPlan, type PlanItem } from '../practice/plan';
import {
  content,
  findLesson,
  isSilent,
  usePracticeSession,
  WARMUP_COUNT,
  type SkillResult,
} from '../practice/usePracticeSession';
import { isLessonSeen, markWarmedUp, seenLessons, setWarmUpAt, warmedUpLessons, warmUpAt } from '../progress/seen';
import { isLessonDone, practicedTemplates, testedOutCourses } from '../progress/testOut';
import { skillProgress, useMastery } from '../progress/useMastery';
import type { AttemptLog } from '../sync/outbox';
import { useTitle } from '../lib/title';

type Session = ReturnType<typeof usePracticeSession>;

const pill =
  'inline-flex h-11 items-center gap-2 rounded-full bg-raised px-5 font-medium ring-1 ring-line transition-transform duration-[var(--dur-fast)] hover:bg-line active:scale-95';
const primary =
  'inline-flex h-11 items-center gap-2 rounded-full bg-accent px-6 font-semibold text-on-accent transition-transform duration-[var(--dur-fast)] active:scale-95';
const unlockOnTap = () => {
  if (audio.getState() !== 'ready') audio.unlock().catch((err: unknown) => console.error('audio unlock failed', err));
};
const isControl = (t: EventTarget | null) => t instanceof HTMLElement && !!t.closest('button, a, input, select, textarea');

/** A key's name next to its control, for a mouse and keyboard only; drawn by CSS, so it stays out of the control's text. */
const Kbd = ({ name, onAccent }: { name: string; onAccent?: boolean }) => (
  <span
    aria-hidden
    data-key={name}
    className={`hidden rounded border px-1.5 text-xs font-medium after:content-[attr(data-key)] pointer-fine:inline ${onAccent ? 'border-current opacity-70' : 'border-line text-muted'}`}
  />
);

// Sound on pointerdown (no click delay), click only for keyboard; never bubbles into "tap anywhere".
const tap = (fn: () => void) => ({
  onPointerDown: (e: PointerEvent) => {
    e.stopPropagation();
    if (e.button === 0) fn();
  },
  onClick: (e: MouseEvent) => e.detail === 0 && fn(),
});

const nameIn = (key: Key, midi: number) => spellName(noteName(midi, key, 'letter'));
// A tap-beat's key is only the melody's: timing is the question, so no key line.
const keyName = (q: Question) => (q.key && q.tonicMidi !== null && q.kind !== 'tap-beat' ? nameIn(q.key, q.tonicMidi) : null);

function PracticePage() {
  const { lessonId } = Route.useParams();
  const { t } = useLingui();
  useTitle(findLesson(lessonId)?.title ?? t`Not found`);
  return <FullScreen>{findLesson(lessonId) ? <Practice key={lessonId} lessonId={lessonId} /> : <NotFound />}</FullScreen>;
}

export function FullScreen({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user">
        <div className="fixed inset-0 z-30 flex flex-col overflow-x-clip overflow-y-auto bg-bg pt-[calc(var(--safe-top)+0.75rem)] pr-[calc(var(--safe-right)+1.25rem)] pb-[calc(var(--safe-bottom)+1.25rem)] pl-[calc(var(--safe-left)+1.25rem)]">
          <div className="mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col">
            {children}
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

const guides = new Map<string, string | null>();
/**
 * A template's guided first question, as the warm-up says it (its `COACH` first lines): templates with the same guide
 * teach the same thing. Null for an id that isn't a content template (a Song lab attempt, a removed template).
 */
export const guide = (id: string): string | null => {
  if (!guides.has(id)) {
    const t = content.templates.find((t) => t.id === id);
    const q = t && generate(t, 1);
    const lines = q && COACH[q.kind].first(q, !!SOUND[q.kind]?.preview);
    guides.set(id, lines ? `${lines.listening}\n${lines.answering}` : null);
  }
  return guides.get(id)!;
};

/**
 * Unread lesson → its page. First time (no attempts) → unscored warm-up, then the full scored session, long enough to pass a skill. A warm-up finished or
 * skipped isn't offered again; it can be skipped only when every kind in the lesson was practised before (its guided first
 * question already seen elsewhere).
 */
function Practice({ lessonId }: { lessonId: string }) {
  const userId = useSession().data?.user.id ?? '';
  const { practiced, attempts, loaded } = useMastery();
  const lesson = findLesson(lessonId)!;
  // Decided once, when the log is read: this session's own attempts don't turn it into a non-first visit.
  const [first, setFirst] = useState<boolean>();
  const [scored, setScored] = useState(false);
  const [round, setRound] = useState(0);
  if (loaded && first === undefined) setFirst(!lesson.exercises.some((t) => practiced.has(t)));
  if (!loaded || first === undefined) return null;
  // Theory only: nothing to practise, the lesson page is the lesson.
  if (!lesson.exercises.length) return <Navigate to="/learn/$lessonId" params={{ lessonId }} replace />;
  if (!isLessonSeen(lesson, seenLessons(userId), practiced)) return <Navigate to="/learn/$lessonId" params={{ lessonId }} replace />;
  // Staged from the attempts as they are now; the session keeps the plan it started with.
  const plan = (count?: number): PlanItem[] =>
    stageTimbres(
      content,
      lesson.exercises.map((templateId) => ({ templateId, count: count ?? content.templates.find((t) => t.id === templateId)!.questionCount })),
      attempts,
    );
  const againCount = plan().reduce((n, i) => n + i.count, 0);
  const again = () => {
    setFirst(false);
    setRound((n) => n + 1);
  };
  if (!first) {
    // Practised before: no warm-up, so a position left from one is stale.
    if (warmUpAt(userId, lessonId)) setWarmUpAt(userId, lessonId, 0);
    return <PracticeRun key={round} plan={plan()} lessonId={lessonId} onAgain={again} againCount={againCount} />;
  }
  const warmedUp = () => markWarmedUp(userId, lessonId);
  if (scored || warmedUpLessons(userId).has(lessonId))
    return <PracticeRun key="scored" plan={plan()} lessonId={lessonId} onAgain={again} againCount={againCount} />;
  const known = new Set([...practiced].map(guide).filter((g): g is string => g !== null));
  const skippable = lesson.exercises.every((t) => known.has(guide(t) ?? ''));
  const start = () => {
    warmedUp();
    setScored(true);
  };
  // A warm-up left midway resumes at the question it was on.
  return (
    <PracticeRun
      key="warmup"
      plan={plan(WARMUP_COUNT)}
      warmup
      againCount={againCount}
      onStart={start}
      onSkip={skippable ? start : undefined}
      onWarmedUp={warmedUp}
      startAt={warmUpAt(userId, lessonId)}
      onIndex={(i) => setWarmUpAt(userId, lessonId, i)}
    />
  );
}

/**
 * `home`: started from Today (/session), so leaving goes back there rather than to Learn.
 * `testOut`: the run id stamped on its attempts; each kind's first question is guided and `summary` replaces the usual one.
 * `lessonId`: the lesson practised, for the summary's next step. `onAgain`: Practise again, `againCount` its length. Warm-up only: `onStart` starts
 * the scored questions (`againCount` of them), `onSkip` (when offered) skips the rest, `onWarmedUp` runs when the warm-up is done. `startAt`: the
 * question to start at; `onIndex` hears where to resume: each question's index as it comes up, the next one's once it is answered.
 */
export function PracticeRun({
  plan,
  warmup = false,
  onStart,
  onSkip,
  onWarmedUp,
  onAgain,
  againCount,
  lessonId,
  home = false,
  testOut,
  summary,
  startAt,
  onIndex,
}: {
  plan: PlanItem[];
  warmup?: boolean;
  onStart?: () => void;
  onSkip?: () => void;
  onWarmedUp?: () => void;
  onAgain?: () => void;
  againCount?: number;
  lessonId?: string;
  home?: boolean;
  testOut?: string;
  summary?: (right: number, total: number, missed: string[]) => ReactNode;
  startAt?: number;
  onIndex?: (index: number) => void;
}) {
  const { t } = useLingui();
  const log = useAttemptLog();
  const userId = useSession().data?.user.id ?? '';
  const s = usePracticeSession(plan, { engine: audio, log, warmup, testOut, anchorMidi: getAnchor(userId).midi, startAt });
  // Attempts before this session, to tell which skills become mastered in it.
  const [before] = useState(() => log.all());
  const done = s.phase === 'summary' ? s.total : s.index + (s.phase === 'feedback' ? 1 : 0);
  useEffect(() => {
    if (warmup && s.phase === 'summary') onWarmedUp?.();
  }, [warmup, s.phase]);
  // Once a question is answered, the next one is where to resume.
  useEffect(() => {
    if (s.phase !== 'summary') onIndex?.(s.phase === 'feedback' ? s.index + 1 : s.index);
  }, [s.index, s.phase]);
  // Esc leaves as ✕ does; not while typing, nor when something else (an open dialog) already took the key.
  const leave = home ? '/' : '/learn';
  const navigate = useNavigate();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || isTyping(e.target) || document.querySelector('dialog[open], [aria-modal="true"]')) return;
      void navigate({ to: leave });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [leave, navigate]);
  return (
    <>
      <header className="flex items-center gap-4">
        <Link to={leave} aria-label={t`End practice`} aria-keyshortcuts="Escape" className="-ml-2 grid size-11 place-items-center rounded-full text-muted hover:text-fg">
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
        {warmup ? (
          <span className="text-sm text-muted">
            <Trans>Warm-up · doesn't count</Trans>
          </span>
        ) : (
          <span aria-hidden className="w-12 text-right text-sm text-muted tabular-nums">
            {Math.min(s.index + 1, s.total)}/{s.total}
          </span>
        )}
      </header>
      {warmup && onSkip && s.phase !== 'summary' && (
        <div className="-mb-2 flex justify-end">
          <button type="button" onClick={onSkip} className="-mr-3 h-11 rounded-full px-3 text-sm font-medium underline underline-offset-2 hover:bg-raised">
            <Trans>Skip warm-up</Trans>
          </button>
        </div>
      )}
      {s.saveFailed && (
        <p role="alert" className="mt-3 text-center text-sm text-danger">
          <Trans>Some answers couldn't be saved on this device and won't count towards mastery.</Trans>
        </p>
      )}
      {s.phase === 'summary' && warmup ? (
        <section className="grid flex-1 place-content-center justify-items-center gap-5 text-center">
          <p id="warmup-done" className="text-xl font-semibold text-balance">
            <Trans>Warm-up done. Next: {againCount} questions that count.</Trans>
          </p>
          <button type="button" autoFocus aria-describedby="warmup-done" onClick={onStart} className={pill}>
            <Trans>Start</Trans>
          </button>
        </section>
      ) : s.phase === 'summary' && summary ? (
        summary(s.right, s.total, s.missed)
      ) : s.phase === 'summary' ? (
        <Summary results={s.results} total={s.total} before={before} log={log} home={home} lessonId={lessonId} onAgain={onAgain} againCount={againCount} />
      ) : (
        // min-h-0 down to the player, so it fits the screen: the pad stays in view and only the prompt scrolls.
        <div className="mt-3 flex min-h-0 flex-1 flex-col sm:mt-6">
          {isSilent(s.question) ? (
            // Nothing plays until the answer, so no gate: the answer's tap unlocks sound for its feedback note.
            <div className="flex min-h-0 flex-1 flex-col" onPointerDownCapture={unlockOnTap} onClickCapture={unlockOnTap}>
              <Player s={s} warmup={warmup} coached={warmup || !!testOut} guided={(warmup || !!testOut) && guidedHere(s)} />
            </div>
          ) : (
            <SoundGate>
              <Player s={s} warmup={warmup} coached={warmup || !!testOut} guided={(warmup || !!testOut) && guidedHere(s)} />
            </SoundGate>
          )}
        </div>
      )}
    </>
  );
}

/** Its template's first question, unless an earlier one in the run already said the same guided lines (two hum templates). */
export const guidedHere = (s: Pick<Session, 'question' | 'firstOfTemplate' | 'earlierTemplates'>) => {
  const mine = guide(s.question.templateId);
  return s.firstOfTemplate && !s.earlierTemplates.some((id) => mine !== null && guide(id) === mine);
};

/** `coached`: the run has coach lines; `guided`: this question shows them. */
function Player({ s, warmup, coached, guided }: { s: Session; warmup: boolean; coached: boolean; guided: boolean }) {
  const { t } = useLingui();
  const q = s.question;
  const feedback = s.phase === 'feedback';
  const answer = q.answer;
  const shown = COACH[q.kind].name?.(answer, q) ?? answer;
  // A self-graded hum names the asked degree (♭3 in minor); otherwise the answer as the kind names it. Read "flat 3".
  const said = <Spoken text={s.correct === null && q.key ? degreeLabel(q.key, answer as Degree) : shown} />;
  const right = s.correct === true;
  const key = keyName(q);
  // Modulation: both keys, the first one and the one the right move went to.
  const move = q.kind === 'modulation' ? modulationTarget(q.key!, q.tonicMidi!, answer as ModulationMove) : null;
  const to = move?.key;
  // Both keys by letter plus interval (F major up a whole step: G major), never past seven sharps or flats.
  const [from, target] = move ? modulationNames(q.key!, answer as ModulationMove).map(spellName) : [];
  const coachLines = COACH[q.kind];
  const Answer = ANSWER_UI[q.kind];
  // Warm-up: hear a choice, then Check. Kinds without a preview sound commit on tap.
  const previews = warmup && !!SOUND[q.kind]?.preview;
  const [live, setLive] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setLive(true));
    return () => cancelAnimationFrame(id);
  }, []);
  const check = () => s.selected && s.answer(s.selected);
  const checkable = previews && s.phase === 'answering' && !!s.selected;
  // An anchor hum has nothing to replay until Reveal; only questions in a key have a home to play.
  const replayable = q.prompt.length > 0 && (q.context.length > 0 || s.revealed || q.kind !== 'hum');
  // Tap-beat is about timing: home has no meaning there (nor over its calibration or a running take).
  const tonic = q.tonicMidi !== null && q.kind !== 'tap-beat';
  // Calibrating taps (no offset on this device yet): the guided line says so, not how the groove goes.
  const calibrating = useTapOffset() === null && q.kind === 'tap-beat';
  // The player's keys, handled once here for every kind and captured first, so an answer UI's own copy doesn't also run:
  // Enter or Space checks a selected warm-up answer (over the answer buttons too), else Space replays (not over a focused
  // control, which keeps Space for itself), T plays home and, in the feedback, Enter continues. Never while typing in a text field.
  const answers = useRef<HTMLDivElement>(null);
  // Answered by a tap: continue still takes focus (so Enter never re-presses the pick) but shows no focus ring, which
  // iOS draws for any focus moved by script. A key press brings the ring back.
  const [byPointer, setByPointer] = useState(false);
  // Continue, unless the answer UI is busy in the feedback (a tap-beat practice take marks itself data-busy).
  const next = () => !answers.current?.querySelector('[data-busy]') && s.next();
  const latest = useRef({ check, checkable, replay: s.replay, playTonic: s.playTonic, replayOn: false, tonic, next, feedback });
  latest.current = { check, checkable, replay: s.replay, playTonic: s.playTonic, replayOn: replayable && s.phase !== 'listening', tonic, next, feedback };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      setByPointer(false);
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
      const { check, checkable, replay, playTonic, replayOn, tonic, next, feedback } = latest.current;
      const run = (fn: () => void) => {
        e.preventDefault();
        e.stopPropagation();
        fn();
      };
      if ((e.key === 'Enter' || e.key === ' ') && checkable) {
        if (isControl(e.target) && !answers.current?.contains(e.target as Node) && !(e.target as HTMLElement).closest('[data-check]')) return;
        run(check);
      } else if (e.key === ' ' && replayOn && !isControl(e.target)) run(replay);
      else if (e.key.toLowerCase() === 't' && tonic) run(playTonic);
      // "Press Enter to continue", wherever focus went (a feedback control that unmounted).
      else if (e.key === 'Enter' && feedback && !isControl(e.target)) run(next);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);
  // The guided first question: how a question works, said once.
  const coach =
    guided
      ? calibrating && s.phase === 'answering'
        ? t`First, tap along to 12 clicks so the app can time your taps on this device. Then Start the groove.`
        : s.phase === 'listening'
        ? coachLines.first(q, previews).listening
        : s.phase === 'answering'
          ? coachLines.first(q, previews).answering
          : null
      : null;
  return (
    // Tap anywhere to continue. Checks the rendered phase, so the tap that answered doesn't also advance.
    // Phone: a full-height column, the prompt above and the pad pinned at the bottom. From sm up the prompt has a fixed
    // height and the two stay together in the middle, so the pad never moves between phases; a short screen (a phone on
    // its side) keeps the phone's column.
    <div className="group/player flex min-h-0 flex-1 flex-col sm:justify-center" onPointerDownCapture={() => setByPointer(true)} onPointerDown={() => feedback && next()}>
      <div className="flex min-h-12 flex-1 flex-col items-center justify-center-safe gap-3 overflow-y-auto py-2 text-center sm:min-h-72 sm:flex-none sm:justify-end sm:gap-5 [@media(max-height:600px)]:min-h-12 [@media(max-height:600px)]:flex-1 [@media(max-height:600px)]:justify-center-safe [@media(max-height:600px)]:gap-2">
        {/* The right answer, never the pick: feedback leads with what it was. */}
        {feedback && (q.kind === 'degree-id' || (q.kind === 'hum' && q.key)) && (
          <m.div
            className="shrink-0"
            initial={{ scale: 0.85, opacity: 0.5 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
          >
            <DegreeBadge degree={Number(q.answer) as Parameters<typeof DegreeBadge>[0]['degree']} size="lg" mode={q.key?.mode} />
          </m.div>
        )}
        {/* Rendered empty first and filled a frame later: a live region added together with its text may not be announced. */}
        {coached && (
          // Below the question on a phone, so when space is short the question stays in view and the how-to scrolls.
          <p aria-live="polite" className="text-sm text-muted text-balance max-sm:order-last sm:text-base">
            {live && coach && <Spoken text={coach} />}
          </p>
        )}
        <p role="status" className="text-xl font-semibold tracking-tight text-balance sm:min-h-16 sm:text-2xl">
          {s.phase === 'listening' && (
            <span className="font-medium text-muted">
              <Trans>Listen…</Trans>
            </span>
          )}
          {s.phase === 'answering' && <Spoken text={coachLines.ask(q, s.revealed)} />}
          {feedback && (
            <span className="flex flex-col items-center gap-1">
              {/* Inline, so a wrapped heading keeps its icon next to the first words. */}
              <span>
                {/* A tap-beat's first take is the answer; practice takes after it are said apart, below. */}
                {q.kind === 'tap-beat' && (
                  <span className="mr-2 font-medium text-muted">
                    <Trans>Your answer:</Trans>
                  </span>
                )}
                {s.correct === null ? (
                  q.key ? <Trans>It was degree {said}</Trans> : <Trans>It was your anchor</Trans>
                ) : right ? (
                  <>
                    <Check aria-hidden className="mr-2 inline size-6 align-[-0.2em] text-accent" strokeWidth={3} />
                    <Trans>Correct</Trans>
                  </>
                ) : (
                  <>
                    <X aria-hidden className="mr-2 inline size-6 align-[-0.2em] text-danger" strokeWidth={3} />
                    {q.kind === 'dictation' ? (
                      // A phrase gets its own line, each note evenly spaced (a dotted one too), so a long one stays short.
                      <>
                        <Trans>Not quite: it was</Trans>
                        <span className="mt-1 flex flex-wrap justify-center gap-x-[0.4em] text-base tabular-nums sm:text-xl">
                          {shown.split(' ').map((note, i) => (
                            <span key={i}>
                              <Spoken text={note} />
                            </span>
                          ))}
                        </span>
                      </>
                    ) : shown ? (
                      <Trans>Not quite: it was {said}</Trans>
                    ) : (
                      <Trans>Not quite</Trans>
                    )}
                  </>
                )}
              </span>
              <span className="text-sm font-normal sm:text-base">
                <Spoken text={coachLines.explain(q, answer, s.chosen)} />
              </span>
              {key && (
                <span className="text-sm font-normal text-muted sm:text-base">
                  {to ? (
                    to.mode === 'minor' ? <Trans>From {from} major to {target} minor</Trans> : <Trans>From {from} major to {target} major</Trans>
                  ) : q.key?.mode === 'minor' ? <Trans>Key: {key} minor</Trans> : q.key?.mode === 'mixolydian' ? <Trans>Key: {key} Mixolydian</Trans> : q.key?.mode === 'dorian' ? <Trans>Key: {key} Dorian</Trans> : <Trans>Key: {key} major</Trans>}
                </span>
              )}
            </span>
          )}
        </p>
      </div>

      <div className="mt-2 mb-2 flex shrink-0 items-center justify-center gap-3 sm:mb-3">
        {replayable && (
          <button type="button" className={pill} disabled={s.phase === 'listening'} {...tap(s.replay)}>
            <RotateCcw aria-hidden className="size-4" />
            <Trans>Replay</Trans>
            {!checkable && !feedback && <Kbd name="Space" />}
          </button>
        )}
        {tonic && (
          <button type="button" className={pill} {...tap(s.playTonic)}>
            <House aria-hidden className="size-4" />
            <Trans>Play tonic</Trans>
            <Kbd name="T" />
          </button>
        )}
      </div>

      <div ref={answers} className="shrink-0">
        <Answer
          q={q}
          phase={s.phase}
          onAnswer={s.answer}
          onPreview={previews ? s.select : undefined}
          onReplay={s.replay}
          onTonic={s.playTonic}
          selected={s.selected}
          chosen={s.chosen}
          correct={s.correct}
          lit={s.lit}
          onReveal={s.reveal}
          revealed={s.revealed}
          warmup={warmup}
        />
      </div>

      {/* Kept for Continue and Check, and kept empty before an answer, so the line appearing never moves the pad. */}
      {/* Hidden while the answer UI is busy (a tap-beat practice take), when continuing is off. */}
      <div className="mt-3 grid h-11 shrink-0 place-items-center group-has-[[data-busy]]/player:invisible">
        {feedback ? (
          // Its own key: a fresh node, so autoFocus takes focus from the pick even when Check was this slot's button.
          <button key="next" type="button" autoFocus onClick={next} className={`text-sm font-medium text-muted ${byPointer ? 'focus-visible:outline-none' : ''}`}>
            {/* Said the way this pointer works: tap on touch, click or Enter with a mouse. */}
            <span className="pointer-fine:hidden">
              <Trans>Tap anywhere to continue</Trans>
            </span>
            <span className="hidden pointer-fine:inline">
              <Trans>Click anywhere or press Enter to continue</Trans>
            </span>
          </button>
        ) : (
          previews && (
            // Primary once there is something to check.
            <button
              type="button"
              data-check
              aria-keyshortcuts="Enter Space"
              key="check"
              className={checkable ? primary : `${pill} disabled:opacity-50`}
              disabled={!checkable}
              onClick={check}
            >
              <Trans>Check</Trans>
              {checkable && <Kbd name="Enter" onAccent />}
            </button>
          )
        )}
      </div>
    </div>
  );
}

type Status = Record<string, { mastery: Mastery; was: Mastery; newly: boolean; dueIn: number | null }>;
/** The next step offered: the lesson after this one once it is done, else this one again. */
type Next = { nextLesson: { id: string; title: string } | null; more: boolean };

function Summary({
  results,
  total,
  before,
  log,
  home,
  lessonId,
  onAgain,
  againCount,
}: {
  results: SkillResult[];
  total: number;
  before: Promise<AttemptRecord[]>;
  log: AttemptLog;
  home: boolean;
  lessonId?: string;
  onAgain?: () => void;
  againCount?: number;
}) {
  const userId = useSession().data?.user.id ?? '';
  const [status, setStatus] = useState<Status | null>(null);
  const [next, setNext] = useState<Next | null>(null);
  const [crossed, setCrossed] = useState(false);
  useEffect(() => {
    let live = true;
    // IndexedDB runs transactions in order, so all() sees every attempt added during the session.
    void Promise.all([before, log.all()]).then(([was, now]) => {
      if (!live) return;
      const tz = new Date().getTimezoneOffset();
      const today = localDay(Date.now(), tz);
      const entries = results.map(({ skillId }) => {
        const cls = content.skills.find((k) => k.id === skillId)?.mastery;
        const mastery = masteryOf(now, skillId, cls);
        const prev = masteryOf(was, skillId, cls);
        const { dueDay } = reviewOf(now, skillId, tz, cls);
        return [skillId, { mastery, was: prev, newly: mastery.mastered && !prev.mastered, dueIn: mastery.passed && dueDay !== null ? dueDay - today : null }] as const;
      });
      setStatus(Object.fromEntries(entries));
      // A wrong pick here that counted as a miss for another skill (mastery's `counts`): worth one line of why.
      const old = new Set(was.map((a) => a.id));
      setCrossed(now.some((a) => !old.has(a.id) && a.correct === false && results.some(({ skillId }) => !a.skillIds.includes(skillId) && counts(a, skillId))));
      // The next step, from the log as it is now: Today's plan, or this lesson's place in the course.
      const seen = seenLessons(userId);
      const testedOut = testedOutCourses(now);
      const mastery = new Map(content.skills.map((k) => [k.id, masteryOf(now, k.id, k.mastery)]));
      const practiced = practicedTemplates(now);
      const done = (l: (typeof content.lessons)[number]) => isLessonDone(l, mastery, seen, testedOut, practiced);
      const lessonOf = (id: string | null | undefined) => {
        const l = id ? findLesson(id) : undefined;
        return l ? { id: l.id, title: l.title } : null;
      };
      if (home) {
        const plan = todayPlan(content, now, today, tz, seen, testedOut);
        setNext({ nextLesson: lessonOf(plan.newLessonId), more: plan.items.length > 0 });
      } else {
        const lesson = lessonId ? findLesson(lessonId) : undefined;
        setNext({ nextLesson: lesson && done(lesson) ? lessonOf(content.lessons.find((l) => !done(l))?.id) : null, more: true });
      }
    }, (err: unknown) => console.error('mastery unavailable', err));
    return () => void (live = false);
    // Results are final once the summary shows; read them once.
  }, [before, log]);

  const celebrate = status && Object.values(status).some((s) => s.newly);
  const lesson = lessonId ? findLesson(lessonId) : undefined;
  const nextLesson = next?.nextLesson;
  const again = !!next?.more && !!onAgain;
  // Under half right: going back over the lesson is the better next step, so it leads.
  const graded = results.reduce((n, r) => n + r.total, 0);
  const struggled = !!lesson && graded > 0 && results.reduce((n, r) => n + r.correct, 0) / graded < 0.5;
  const review = lesson && (
    <Link to="/learn/$lessonId" params={{ lessonId: lesson.id }} className={struggled || !(nextLesson || again) ? primary : pill}>
      <Trans>Review the lesson</Trans>
    </Link>
  );
  return (
    <section className="mt-3 flex flex-1 flex-col sm:mt-10">
      <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
        {celebrate ? <Trans>New skill mastered!</Trans> : <Trans>Session complete</Trans>}
      </h1>
      {/* The lesson's name, unless its one skill already says it. */}
      {lesson && !results.some((r) => content.skills.find((k) => k.id === r.skillId)?.title === lesson.title) && <p className="mt-2 text-muted">{lesson.title}</p>}
      <ul className="mt-4 grid gap-3 sm:mt-6">
        {results.map((r) => (
          <SkillRow key={r.skillId} result={r} status={status?.[r.skillId]} />
        ))}
      </ul>
      <p className="mt-4 text-sm text-muted">
        {/* Why "counted so far" can run ahead of a skill's questions here. */}
        {crossed && <Trans>A wrong pick also counts as a miss for the answer you picked.</Trans>}{' '}
        {/* Only when it differs (a short first session): the header already counted this one. */}
        {again && againCount && againCount !== total ? <Trans>Practise again asks {againCount} questions.</Trans> : null}
      </p>
      {/* Side by side where they fit, so a phone (iPhone 13) shows every action without scrolling. */}
      <div className="mt-4 flex flex-col items-center gap-3 sm:mt-10">
        {/* The first offered is the main button; under half right, Review the lesson. */}
        <div className="flex flex-wrap justify-center gap-3">
          {struggled && review}
          {nextLesson && (
            <Link to="/learn/$lessonId" params={{ lessonId: nextLesson.id }} className={struggled ? pill : primary}>
              <Trans>Next lesson: {nextLesson.title}</Trans>
            </Link>
          )}
          {again && (
            <button type="button" onClick={onAgain} className={nextLesson || struggled ? pill : primary}>
              <Trans>Practise again</Trans>
            </button>
          )}
          {!struggled && review}
        </div>
        <Link to={home ? '/' : '/learn'} className="inline-flex h-11 items-center px-4 text-sm font-medium text-muted hover:text-fg">
          {home ? <Trans>Back to Today</Trans> : <Trans>Back to Learn</Trans>}
        </Link>
      </div>
    </section>
  );
}

function SkillRow({ result: { skillId, correct, total, hummed, nailed, close }, status }: { result: SkillResult; status?: Status[string] }) {
  const { t } = useLingui();
  const title = content.skills.find((k) => k.id === skillId)?.title ?? skillId;
  const ms = status?.mastery;
  const pct = Math.round((ms?.accuracy ?? 0) * 100);
  const trials = ms?.trials ?? 0;
  const from = status ? Math.round(status.was.accuracy * 100) : 0;
  const improved = !!status && status.was.trials >= 5 && trials >= 5 && pct - from >= 5;
  const dueIn = status?.dueIn;
  const towards = Math.round(skillProgress(ms) * 100);
  const tenths = Math.floor((ms?.accuracy ?? 0) * 10); // never rounds up to the 9 in 10 mastery needs
  const days = ms?.days ?? 0;
  return (
    <li className="grid gap-2 rounded-2xl bg-surface p-3 ring-1 ring-line sm:gap-3 sm:p-4">
      <div className="flex items-center gap-4">
        <div className="min-w-0 flex-1">
          <p className="font-medium">{title}</p>
          {total > 0 && (
            <p className="text-sm text-muted tabular-nums">
              <Trans>
                {correct} of {total} right this session
              </Trans>
            </p>
          )}
          {hummed > 0 && (
            <p className="text-sm text-muted tabular-nums">
              <Trans>
                Hummed {hummed}: {nailed} nailed, {close} close
              </Trans>
            </p>
          )}
          {improved && (
            <p className="text-sm text-muted tabular-nums">
              <Trans>
                Up from {from}% to {pct}%
              </Trans>
            </p>
          )}
          {dueIn != null && (
            <p className="text-sm text-muted">
              {dueIn <= 0 ? <Trans>Review due today</Trans> : dueIn === 1 ? <Trans>Review due tomorrow</Trans> : <Trans>Next review in {dueIn} days</Trans>}
            </p>
          )}
        </div>
        {ms?.mastered && (
          // The only spring in the app: a skill newly mastered.
          <m.span
            initial={status!.newly ? { scale: 0.5, opacity: 0 } : false}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 420, damping: 16 }}
            className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-sm font-semibold text-on-accent"
          >
            <Award aria-hidden className="size-4" />
            <Trans>Mastered</Trans>
          </m.span>
        )}
      </div>
      {ms && !ms.mastered && (
        <div className="grid gap-1.5">
          <div
            role="progressbar"
            aria-label={t`Towards mastery: ${title}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={towards}
            className="h-1.5 overflow-hidden rounded-full bg-raised"
          >
            <div className="h-full rounded-full bg-accent" style={{ width: `${towards}%` }} />
          </div>
          <p className="text-sm text-muted tabular-nums">
            {trials < 20 ? (
              <Trans>Answer it 20 times, 9 in 10 right, to master it: {trials} of 20 counted so far.</Trans>
            ) : ms.accuracy < 0.9 ? (
              <Trans>Answer it 9 in 10 right to master it: about {tenths} in 10 over your last 20.</Trans>
            ) : ms.passed ? (
              // Passed (theory skills have no keys or sounds to check): mastery is shown over time, on different days.
              <Trans>
                Passed. Practise it on {MASTERY_DAYS} different days to master it: {days} so far.
              </Trans>
            ) : ms.keys < MASTERY_KEYS && ms.timbres < 2 ? (
              // Keys and sounds aren't the learner's to pick: sessions bring them in, so say what comes, not what to do.
              <Trans>Nearly there. Next time some questions use other keys and other instruments; get those right too to master it.</Trans>
            ) : ms.keys < MASTERY_KEYS ? (
              <Trans>Nearly there. Next time some questions use other keys; get those right too to master it.</Trans>
            ) : (
              <Trans>Nearly there. Next time some questions use other instruments, not only piano; get those right too to master it.</Trans>
            )}
          </p>
        </div>
      )}
    </li>
  );
}

export const Route = createLazyRoute('/_app/practice/$lessonId')({ component: PracticePage });
