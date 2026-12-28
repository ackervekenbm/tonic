// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { Trans, useLingui } from '@lingui/react/macro';
import { createLazyRoute, Link, Navigate, useNavigate } from '@tanstack/react-router';
import type { Lesson } from '@tonic/content';
import { degreeLabel, generate, localDay, modulationNames, noteName, type Degree, type Key, type ModulationMove, type Question, modulationTarget } from '@tonic/engine';
import { Check, House, RotateCcw, X } from 'lucide-react';
import { useEffect, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from 'react';
import { isTyping } from '../components/AnswerPad';
import { DegreeBadge } from '../components/DegreeBadge';
import { Loading } from '../components/Loading';
import { Spoken } from '../components/Spoken';
import { useAttemptLog } from '../components/Shell';
import { SoundGate } from '../components/SoundGate';
import { TabBar } from '../components/TabBar';
import { ANSWER_UI, COACH, SOUND } from '../exercises/registry';
import { audio } from '../lib/audio';
import { getAnchor } from '../lib/anchor';
import { useSession } from '../lib/auth';
import { spellName } from '../lib/notation';
import { useTapOffset } from '../lib/tapOffset';
import { lessonStaged, practiceResults, runPlan, type PlanItem } from '../practice/plan';
import { content, findLesson, isSilent, usePracticeSession } from '../practice/usePracticeSession';
import { isPassed, lessonProgress, PASS, PRACTICE_SIZE, runsOf, testTemplates, type LessonProgress, type RunKind } from '../progress/lessonProgress';
import { isLessonSeen, seenLessons } from '../progress/seen';
import { testedOutCourses } from '../progress/testOut';
import { useProgress } from '../progress/useProgress';
import { useTitle } from '../lib/title';
import { focusOnMount, isControl, pill } from '../lib/ui';

export type Session = ReturnType<typeof usePracticeSession>;

export const primary =
  'inline-flex h-11 items-center gap-2 rounded-full bg-accent px-6 font-semibold text-on-accent transition-transform duration-[var(--dur-fast)] active:scale-95';
const unlockOnTap = () => {
  if (audio.getState() !== 'ready') audio.unlock().catch((err: unknown) => console.error('audio unlock failed', err));
};

/** A key's name next to its control, for a mouse and keyboard from `sm` up (no room at 320 px); drawn by CSS, so it stays out of the control's text. */
const Kbd = ({ name, onAccent }: { name: string; onAccent?: boolean }) => (
  <span
    aria-hidden
    data-key={name}
    className={`hidden rounded border px-1.5 text-xs font-medium after:content-[attr(data-key)] sm:pointer-fine:inline ${onAccent ? 'border-current opacity-70' : 'border-line text-muted'}`}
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
    <div className="fixed inset-0 z-30 flex flex-col overflow-x-clip overflow-y-auto bg-bg pt-[calc(var(--safe-top)+0.75rem)] pr-[calc(var(--safe-right)+1.25rem)] pb-[calc(var(--safe-bottom)+1.25rem)] pl-[calc(var(--safe-left)+1.25rem)]">
      <div className="mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col">
        {children}
      </div>
    </div>
  );
}

/** The tab bar, back once no question is running: the bottom bar on phones, the sidebar's place from 1024 px. */
export const EndNav = () => (
  <>
    <div aria-hidden className="h-[var(--tabbar-h)] shrink-0 lg:hidden" />
    <div className="lg:fixed lg:top-20 lg:left-[var(--safe-left)]">
      <TabBar />
    </div>
  </>
);

export function NotFound() {
  return (
    <div className="grid flex-1 place-content-center justify-items-center gap-5 text-center">
      <h1 className="text-xl font-semibold">
        <Trans>We couldn't find that lesson.</Trans>
      </h1>
      <Link to="/learn" className={pill}>
        <Trans>Back to Learn</Trans>
      </Link>
    </div>
  );
}

const guides = new Map<string, string | null>();
/**
 * A template's guided first question, as the first practice round says it (its `COACH` first lines): templates with the same guide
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

/** Unread lesson → its page. Then 10-question practice rounds, never scored; the first one (no full round yet) guided. */
function Practice({ lessonId }: { lessonId: string }) {
  const userId = useSession().data?.user.id ?? '';
  const { runs, attempts, loaded } = useProgress();
  const lesson = findLesson(lessonId)!;
  const [round, setRound] = useState(0);
  // Guidance and sounds follow the log until the round's first answer (a pull may land after it opens), then hold.
  const [lock, setLock] = useState<{ guided: boolean; staged: boolean }>();
  if (!loaded) return <Loading />;
  // Theory only: nothing to practise, the lesson page is the lesson.
  if (!lesson.exercises.length) return <Navigate to="/learn/$lessonId" params={{ lessonId }} replace />;
  if (!isLessonSeen(lesson, seenLessons(userId), runs)) return <Navigate to="/learn/$lessonId" params={{ lessonId }} replace />;
  const earlier = practiceResults(lesson, attempts);
  // A round finished in this visit means the next is plain, even before the log has caught up.
  const live = { guided: round === 0 && !runs.some((r) => r.lesson === lessonId && r.kind === 'practice' && r.complete), staged: lessonStaged(earlier) };
  const { guided, staged } = lock ?? live;
  const again = () => {
    setLock(undefined);
    setRound((n) => n + 1);
  };
  return (
    <PracticeRun
      key={`${round}:${guided}:${staged}`}
      plan={runPlan(lesson, 'practice', attempts, content)}
      earlier={earlier}
      run={{ lesson: lessonId, kind: 'practice', guided }}
      onAnswer={() => setLock((l) => l ?? { guided, staged })}
      summary={(s) => <PracticeEnd lesson={lesson} right={s.right} graded={s.graded} onAgain={again} />}
    />
  );
}

/**
 * `run`: a lesson's practice round, test, re-test or review, its answers tagged with it; `guided`: a first practice round
 * (coach lines, a tap previews). `testOut`: the run id stamped on its attempts; each kind's first question is guided.
 * `summary`: the end screen. `earlier`: a practice round's earlier answers, for staging. `onAnswer`: after each answer.
 */
export function PracticeRun({
  plan,
  run,
  testOut,
  summary,
  earlier,
  onAnswer,
}: {
  plan: PlanItem[];
  run?: { lesson: string; kind: RunKind; guided?: boolean };
  testOut?: string;
  summary: (s: Session) => ReactNode;
  earlier?: readonly boolean[];
  onAnswer?: () => void;
}) {
  const { t } = useLingui();
  const log = useAttemptLog();
  const userId = useSession().data?.user.id ?? '';
  const s = usePracticeSession(plan, { engine: audio, log, run, testOut, earlier, anchorMidi: getAnchor(userId).midi });
  const answeredNow = s.phase === 'feedback';
  useEffect(() => {
    if (answeredNow) onAnswer?.();
  }, [answeredNow, onAnswer]);
  const done = s.phase === 'summary' ? s.total : s.index + (s.phase === 'feedback' ? 1 : 0);
  const guidedRound = !!run?.guided;
  const coached = guidedRound || !!testOut;
  const n = Math.min(s.index + 1, s.total);
  const total = s.total;
  const kind = run?.kind ?? 'test'; // Skip ahead is a test too
  // Esc leaves as ✕ does; not while typing, nor when something else (an open dialog) already took the key.
  const leave = '/learn';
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
        <Link
          to={leave}
          aria-label={kind === 'practice' ? t`End practice` : kind === 'test' ? t`End test` : kind === 'retest' ? t`End re-test` : t`End review`}
          aria-keyshortcuts="Escape"
          className="-ml-2 grid size-11 place-items-center rounded-full text-muted hover:text-fg"
        >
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
        {run ? (
          <span className="text-right text-sm text-muted tabular-nums">
            {run.kind === 'practice' ? (
              <Trans>Practice · {n}/{total}</Trans>
            ) : run.kind === 'test' ? (
              <Trans>Test · {n}/{total}</Trans>
            ) : run.kind === 'retest' ? (
              <Trans>Re-test · {n}/{total}</Trans>
            ) : (
              <Trans>Review · {n}/{total}</Trans>
            )}
          </span>
        ) : (
          <span aria-hidden className="w-12 text-right text-sm text-muted tabular-nums">
            {n}/{total}
          </span>
        )}
      </header>
      {s.saveFailed && (
        <p role="alert" className="mt-3 text-center text-sm text-danger">
          {kind === 'practice' ? (
            <Trans>Some answers couldn't be saved on this device.</Trans>
          ) : (
            <Trans>Some answers couldn't be saved on this device, so this run won't count.</Trans>
          )}
        </p>
      )}
      {s.phase === 'summary' ? (
        <>
          {summary(s)}
          <EndNav />
        </>
      ) : (
        // min-h-0 down to the player, so it fits the screen: the pad stays in view and only the prompt scrolls.
        <div className="mt-3 flex min-h-0 flex-1 flex-col sm:mt-6 sm:[@media(max-height:600px)]:mt-2">
          {isSilent(s.question) ? (
            // Nothing plays until the answer, so no gate: the answer's tap unlocks sound for its feedback note.
            <div className="flex min-h-0 flex-1 flex-col" onPointerDownCapture={unlockOnTap} onClickCapture={unlockOnTap}>
              <Player s={s} previews={guidedRound} unscored={run?.kind === 'practice'} coached={coached} guided={coached && guidedHere(s)} />
            </div>
          ) : (
            <SoundGate>
              <Player s={s} previews={guidedRound} unscored={run?.kind === 'practice'} coached={coached} guided={coached && guidedHere(s)} />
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

/** `coached`: the run has coach lines; `guided`: this question shows them; `previews`: a tap hears a choice, Check commits; `unscored`: a practice round. */
function Player({ s, previews: guidedRound, unscored, coached, guided }: { s: Session; previews: boolean; unscored: boolean; coached: boolean; guided: boolean }) {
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
  // A guided round: hear a choice, then Check. Kinds without a preview sound commit on tap.
  const previews = guidedRound && !!SOUND[q.kind]?.preview;
  const [live, setLive] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setLive(true));
    return () => cancelAnimationFrame(id);
  }, []);
  // Too tall for its space, the prompt area scrolls: then a tab stop, so the keyboard can scroll it.
  const prompt = useRef<HTMLDivElement>(null);
  const [scrolls, setScrolls] = useState(false);
  const measure = () => {
    const el = prompt.current;
    if (el) setScrolls(el.scrollHeight > el.clientHeight + 1);
  };
  useEffect(measure);
  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return;
    const watch = new ResizeObserver(measure);
    watch.observe(prompt.current!);
    return () => watch.disconnect();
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
  // Enter or Space checks a selected guided answer (over the answer buttons too), else Space replays (not over a focused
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
      // "Press Enter to continue", wherever focus went (a feedback control that unmounted, the answer that was clicked).
      else if (e.key === 'Enter' && feedback && (!isControl(e.target) || (e.target as HTMLElement).closest('[aria-disabled="true"]')))
        run(() => {
          // The next question can reuse the clicked button: a second or held Enter there would answer it.
          (document.activeElement as HTMLElement | null)?.blur();
          next();
        });
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);
  // The guided first question: how a question works, said once.
  const coach =
    guided
      ? s.revealed && s.phase === 'answering'
        ? t`Grade yourself honestly.`
        : calibrating && s.phase === 'answering'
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
    <div
      className="group/player flex min-h-0 flex-1 flex-col sm:justify-center-safe"
      onPointerDownCapture={() => setByPointer(true)}
      onPointerDown={(e) => {
        if (!feedback) return;
        next();
        if (s.index + 1 < s.total) return;
        // This tap ended the run: it mustn't go on to move focus off the result's heading (mousedown), or to click
        // whatever the result has under the finger (the click after a touch).
        e.preventDefault();
        e.target.addEventListener('touchend', (t) => t.preventDefault(), { once: true });
      }}
    >
      <div ref={prompt} tabIndex={scrolls ? 0 : undefined} className="flex min-h-12 flex-1 flex-col items-center justify-center-safe gap-3 overflow-y-auto py-2 text-center sm:min-h-72 sm:flex-none sm:justify-end sm:gap-5 [@media(max-height:600px)]:min-h-12 [@media(max-height:600px)]:flex-1 [@media(max-height:600px)]:justify-center-safe [@media(max-height:600px)]:gap-2">
        {/* The right answer, never the pick: feedback leads with what it was. No room for it on a phone on its side, where the text says it. */}
        {feedback && (q.kind === 'degree-id' || (q.kind === 'hum' && q.key)) && (
          <div className="shrink-0 animate-pop motion-reduce:animate-none sm:[@media(max-height:600px)]:hidden">
            <DegreeBadge degree={Number(q.answer) as Parameters<typeof DegreeBadge>[0]['degree']} size="lg" mode={q.key?.mode} />
          </div>
        )}
        {/* Rendered empty first and filled a frame later: a live region added together with its text may not be announced. */}
        {coached && (
          // Below the question on a phone or a low screen, so when space is short the question stays in view and the how-to scrolls.
          <p aria-live="polite" className="text-sm text-muted text-balance max-sm:order-last sm:text-base [@media(max-height:600px)]:order-last">
            {live && coach && <Spoken text={coach} />}
          </p>
        )}
        <p role="status" className="text-xl font-semibold tracking-tight text-balance sm:min-h-16 sm:text-2xl [@media(max-height:600px)]:min-h-auto">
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

      <div className="mt-2 mb-3 flex shrink-0 items-center justify-center gap-3">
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
          practice={unscored}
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

/** The log as it is once a run ends (IndexedDB runs transactions in order, so it holds every answer of the run): the lesson's progress. */
export function useProgressAfter(lesson: Lesson): { progress: LessonProgress; today: number } | null {
  const log = useAttemptLog();
  const userId = useSession().data?.user.id ?? '';
  const [after, setAfter] = useState<{ progress: LessonProgress; today: number } | null>(null);
  useEffect(() => {
    let live = true;
    void log.all().then((now) => {
      if (!live) return;
      const today = localDay(Date.now());
      setAfter({ progress: lessonProgress(lesson, runsOf(now, undefined, content), now, seenLessons(userId), testedOutCourses(now, content), today, content), today });
    }, (err: unknown) => console.error('progress unavailable', err));
    return () => void (live = false);
  }, [log, lesson, userId]);
  return after;
}

/** The lesson after this one, in course order. */
export const lessonAfter = (id: string) => content.lessons[content.lessons.findIndex((l) => l.id === id) + 1];

const back = (
  <Link to="/learn" className="inline-flex h-11 items-center px-4 text-sm font-medium text-muted hover:text-fg">
    <Trans>Back to Learn</Trans>
  </Link>
);

/** A practice round's end: how it went, and whether the test looks ready (the test is always offered). Hum only: the lesson is done. */
function PracticeEnd({ lesson, right, graded, onAgain }: { lesson: Lesson; right: number; graded: number; onAgain: () => void }) {
  const after = useProgressAfter(lesson);
  const next = lessonAfter(lesson.id);
  if (!testTemplates(lesson, content).length)
    return (
      <section className="grid flex-1 place-content-center justify-items-center gap-5 text-center">
        <h1 ref={focusOnMount} tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">
          <Trans>Lesson done.</Trans>
        </h1>
        {next && (
          <Link to="/learn/$lessonId" params={{ lessonId: next.id }} className={primary}>
            <Trans>Next lesson: {next.title}</Trans>
          </Link>
        )}
        {back}
      </section>
    );
  if (!after) return null;
  const heading = (
    <h1 ref={focusOnMount} tabIndex={-1} className="text-2xl font-semibold tracking-tight tabular-nums outline-none">
      <Trans>
        {right} of {graded} right.
      </Trans>
    </h1>
  );
  // Passed: a test wouldn't count again, so only a due re-test or review is offered.
  if (isPassed(after.progress)) {
    const { due } = after.progress;
    return (
      <section className="grid flex-1 place-content-center justify-items-center gap-5 text-center">
        {heading}
        <div className="flex flex-wrap justify-center gap-3">
          {due && (
            <Link to="/test/$lessonId" params={{ lessonId: lesson.id }} className={primary}>
              {due === 'retest' ? <Trans>Take the re-test</Trans> : <Trans>Take the review</Trans>}
            </Link>
          )}
          <button type="button" onClick={onAgain} className={due ? pill : primary}>
            <Trans>Practise again</Trans>
          </button>
        </div>
        {back}
      </section>
    );
  }
  const { ready, recent } = after.progress;
  const last = recent ?? { right: 0, of: 0 };
  const take = (label: ReactNode) => (
    <Link to="/test/$lessonId" params={{ lessonId: lesson.id }} className={ready ? primary : pill}>
      {label}
    </Link>
  );
  const again = (
    <button type="button" onClick={onAgain} className={ready ? pill : primary}>
      <Trans>Practise again</Trans>
    </button>
  );
  return (
    <section className="grid flex-1 place-content-center justify-items-center gap-5 text-center">
      {heading}
      <p className="text-balance text-muted tabular-nums">
        {ready ? (
          <Trans>
            Ready for the test? {last.right} of your last {last.of} right.
          </Trans>
        ) : last.of >= PRACTICE_SIZE && last.right / last.of >= PASS ? (
          // Ready by score, but the test plays other instruments that practice hasn't brought in yet.
          <Trans>
            {last.right} of your last {last.of} right. Practise a little more: the test also plays other instruments.
          </Trans>
        ) : (
          <Trans>
            The test needs 9 in 10. Your last {last.of}: {last.right} right.
          </Trans>
        )}
      </p>
      <div className="flex flex-wrap justify-center gap-3">
        {ready ? (
          <>
            {take(<Trans>Take the test</Trans>)}
            {again}
          </>
        ) : (
          <>
            {again}
            {take(<Trans>Take the test anyway</Trans>)}
          </>
        )}
      </div>
      {back}
    </section>
  );
}

export const Route = createLazyRoute('/_app/practice/$lessonId')({ component: PracticePage });
