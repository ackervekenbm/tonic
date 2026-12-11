// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { contentVersion, loadContent } from '@tonic/content';
import { DEFAULT_ANCHOR_MIDI, keyId, KIND_REGISTRY, newSeed, SELF_GRADES, type AudioEngine, type NoteEvent, type Question } from '@tonic/engine';
import type { AttemptRecord } from '@tonic/shared';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { v7 } from 'uuid';
import { SOUND } from '../exercises/registry';
import { useAudioChecked } from '../lib/audioCheck';
import { requestPersistence } from '../lib/persist';
import type { RunKind } from '../progress/lessonProgress';
import type { AttemptLog } from '../sync/outbox';
import { restage, stagedQuestion, type PlanItem } from './plan';

export const content = loadContent();
const version = contentVersion(content);
export const findLesson = (id: string) => content.lessons.find((l) => l.id === id);

export const WARMUP_COUNT = 5;

export type Phase = 'listening' | 'answering' | 'feedback' | 'summary';
/** `correct` of `total` graded answers; self-graded (hummed) ones are counted apart, by grade. */
export interface SkillResult {
  skillId: string;
  correct: number;
  total: number;
  hummed: number;
  nailed: number;
  close: number;
}

const MAX_LATENCY_MS = 600_000; // AttemptRecord.latencyMs limit
const SETTLE_MS = 400; // next() ignores taps this soon after answer(): the second tap of a double tap
const TAP_SETTLE_MS = 1000; // after a tap-beat take: late taps in the groove's rhythm mustn't skip the result
const end = (es: NoteEvent[]) => Math.max(0, ...es.map((e) => e.time + e.duration));
const shift = (es: NoteEvent[], by: number) => es.map((e) => ({ ...e, time: e.time + by }));
/** Kinds that make no sound until the answer: they need no sound gate or audio check. */
export const isSilent = (q: Question) => q.kind === 'note-name' || q.kind === 'key-signature';
const promptOnly = (q: Question) => shift(q.prompt, -q.prompt[0]!.time);

/** Same template, answer and notes: a silent kind (a marked key, a signature) by its answer alone. */
export const sameQuestion = (a: Question, b: Question) =>
  a.templateId === b.templateId && a.answer === b.answer && a.prompt.map((e) => e.midi).join() === b.prompt.map((e) => e.midi).join();

// Round-robin across the plan's templates, each generated `count` times. Anchor questions get the learner's
// anchor in their params, so the logged params say which anchor was asked and the question replays from its seed.
const templateFor = (templateId: string, anchorMidi: number) => {
  const t = content.templates.find((t) => t.id === templateId);
  if (!t) throw new Error(`unknown template ${templateId}`);
  return t.kind === 'tonic-name' || 'anchor' in t.params ? Object.assign({}, t, { params: { ...t.params, anchorMidi } }) : t;
};

export function buildQuestions(plan: PlanItem[], seed: () => number, anchorMidi: number): Question[] {
  const templates = plan.map(({ templateId }) => templateFor(templateId, anchorMidi));
  const qs: Question[] = [];
  for (let i = 0; i < Math.max(0, ...plan.map((p) => p.count)); i++)
    plan.forEach((p, j) => {
      if (i >= p.count) return;
      let q = stagedQuestion(templates[j]!, p.pianoOnly, seed());
      // Never the same question twice in a row (a one-template session would otherwise repeat itself): a few redraws.
      for (let n = 0; n < 5 && qs.length && sameQuestion(qs.at(-1)!, q); n++) q = stagedQuestion(templates[j]!, p.pianoOnly, seed());
      qs.push(q);
    });
  return qs;
}

/**
 * A check's keys spread out: each question in another key from the one before, and the first `min` keyed questions in
 * keys of their own, by redrawing question `i` (a few tries each). Questions without a key are left alone.
 */
export function spreadKeys(qs: Question[], redraw: (i: number) => Question, min = 4): Question[] {
  const out = [...qs];
  const k = (q: Question | undefined) => (q?.key ? keyId(q.key) : null);
  const seen = new Set<string>();
  out.forEach((q, i) => {
    if (!k(q)) return;
    const bad = (q: Question) => k(q) === k(out[i - 1]) || (seen.size < min && seen.has(k(q)!)) || (i > 0 && sameQuestion(out[i - 1]!, q));
    for (let n = 0; n < 20 && bad(out[i]!); n++) out[i] = redraw(i);
    seen.add(k(out[i])!);
  });
  return out;
}

export function usePracticeSession(
  plan: PlanItem[],
  {
    engine,
    log,
    now = Date.now,
    seed = newSeed,
    warmup = false,
    run,
    testOut,
    anchorMidi = DEFAULT_ANCHOR_MIDI,
    startAt = 0,
  }: { engine: AudioEngine; log: AttemptLog; now?: () => number; seed?: () => number; warmup?: boolean; run?: { lesson: string; kind: RunKind; guided?: boolean }; testOut?: string; anchorMidi?: number; startAt?: number },
) {
  const [questions, setQuestions] = useState(() => {
    const qs = buildQuestions(plan, seed, anchorMidi);
    // A test, re-test or review moves between keys; practice keeps buildQuestions' draw.
    return run && run.kind !== 'practice' ? spreadKeys(qs, (i) => stagedQuestion(templateFor(qs[i]!.templateId, anchorMidi), undefined, seed())) : qs;
  });
  // One id for every answer of this run.
  const [runId] = useState(() => v7());
  // `startAt`: a warm-up resumed where it was left.
  const [index, setIndex] = useState(() => Math.max(0, Math.min(startAt, questions.length - 1)));
  const [phase, setPhaseState] = useState<Phase>('listening');
  // The ref is the guard: two taps in one tick both see the same rendered `phase`.
  const phaseRef = useRef<Phase>('listening');
  const setPhase = (p: Phase) => setPhaseState((phaseRef.current = p));
  const [correct, setCorrect] = useState<boolean | null>(null);
  const [chosen, setChosen] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [lit, setLit] = useState<string | null>(null);
  const [answered, setAnswered] = useState<{ templateId: string; skillIds: string[]; correct: boolean | null; selfGrade: AttemptRecord['selfGrade'] }[]>([]);
  // A self-graded kind's prompt (the target) waits for Reveal.
  const [revealed, setRevealed] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const promptOnset = useRef(0);
  const revealedAt = useRef(0);
  // Engine time the last cadence ends: a Reveal during it waits, so the chord isn't cut off.
  const cadenceEnd = useRef(0);
  const answeredAt = useRef(0);
  // After an interruption the listener has lost the key, so the next playback includes the cadence.
  const forceCadence = useRef(startAt > 0); // a resumed run never heard the question before its first
  const lights = useRef<ReturnType<typeof setTimeout>[]>([]);
  // Sound counts as available only once the learner has confirmed they can hear it (the audio check).
  const checked = useAudioChecked();
  const ready = useSyncExternalStore(engine.subscribe, engine.getState) === 'ready' && checked;
  const q = questions[index]!;
  const hidden = !!KIND_REGISTRY[q.kind].selfGraded;

  const clearLights = () => {
    lights.current.forEach(clearTimeout);
    lights.current = [];
    setLit(null);
  };

  // Lost sound before answering (e.g. the tab went to the background): hear the question again after resume.
  useEffect(() => {
    if (ready || isSilent(q) || (phaseRef.current !== 'answering' && phaseRef.current !== 'listening')) return;
    forceCadence.current = true;
    setRevealed(false); // the target is heard again on the next Reveal
    setPhase('listening');
  }, [ready]);

  // Plays the question when it is waiting to be heard and sound is available. Not keyed on `phase`, so
  // opening the answer pad at the prompt's onset doesn't cut the prompt off.
  useEffect(() => {
    if (phaseRef.current !== 'listening') return;
    // Nothing to hear (e.g. naming a marked key): straight to answering, sound or not.
    if (isSilent(q)) {
      promptOnset.current = now();
      return setPhase('answering');
    }
    if (!ready) return;
    const prev = questions[index - 1];
    // The key carries over only from a question that set it (played a cadence) in the same key.
    const cadence = forceCadence.current || !prev?.context.length || !prev.key || !q.key || keyId(prev.key) !== keyId(q.key);
    forceCadence.current = false;
    const events = hidden ? q.context : cadence ? [...q.context, ...q.prompt] : promptOnly(q);
    // Nothing to hear (e.g. naming a marked key): straight to answering.
    if (!events.length) {
      promptOnset.current = now();
      return setPhase('answering');
    }
    const { startsAt, stop } = engine.play(events, q.timbre ?? 'piano');
    cadenceEnd.current = startsAt + end(q.context);
    const onset = startsAt + events.at(-1)!.time - engine.currentTime();
    const timer = setTimeout(() => {
      promptOnset.current = now();
      setPhase('answering');
    }, onset * 1000);
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, [ready, index]);

  useEffect(
    () => () => {
      lights.current.forEach(clearTimeout);
      engine.stopAll();
    },
    [engine],
  );

  /** `sounding`: the chosen note is already playing (the pad struck it on pointerdown), so don't strike it again. */
  function answer(d: string, sounding = false) {
    if (phaseRef.current !== 'answering') return;
    const correct = KIND_REGISTRY[q.kind].grade(q, d);
    // Self-graded: the answer is the grade, given only after Reveal.
    const selfGrade = correct === null ? SELF_GRADES.find((g) => g === d) : null;
    // Not before the target is heard: the second tap of a double tap on Reveal lands here.
    if (selfGrade === undefined || (hidden && (!revealed || now() - revealedAt.current < SETTLE_MS))) return;
    // A silent question had no gate: its answer (a tap or a key, both user gestures) turns sound on for the feedback.
    if (isSilent(q) && engine.getState() !== 'ready') engine.unlock().catch((err: unknown) => console.error('audio unlock failed', err));
    setPhase('feedback');
    const t = now();
    answeredAt.current = t;
    // Warm-up answers never reach the log, so they don't count towards mastery.
    if (!warmup) {
      const record: AttemptRecord = {
        id: v7(),
        skillIds: q.skillIds,
        templateId: q.templateId,
        contentVersion: version,
        generatorVersion: q.generatorVersion,
        seed: q.seed,
        params: testOut
          ? { ...q.params, testOut }
          : run
            ? { ...q.params, run: runId, runKind: run.kind, lesson: run.lesson, runSize: questions.length }
            : { ...q.params },
        key: q.key ? keyId(q.key) : '-',
        // The engine plays piano requests on the synth until (or unless) the samples load.
        timbre: q.timbre === 'piano' && !engine.pianoAvailable() ? 'synth' : (q.timbre ?? '-'),
        answer: d,
        correct,
        selfGrade,
        latencyMs: Math.min(MAX_LATENCY_MS, Math.max(0, Math.round(t - promptOnset.current))),
        clientTs: new Date(t).toISOString(),
      };
      log.add(record).catch((err: unknown) => {
        console.error('attempt not saved', err);
        setSaveFailed(true);
      });
    }
    setChosen(d);

    setCorrect(correct);
    setAnswered((a) => [...a, { templateId: q.templateId, skillIds: q.skillIds, correct, selfGrade }]);

    clearLights();
    const sound = SOUND[q.kind];
    if (!sound) return;
    const events = sound.feedback(q, d, !!correct);
    const played = sounding ? events.slice(1) : events;
    // A preview or Replay still running would play out of time with the feedback; a note the pad just struck rings on.
    if (!sounding) engine.stopAll();
    const { startsAt } = engine.play(played, q.timbre ?? 'piano');
    // Lit when heard: outputLatency is the delay from the scheduled time to the speaker (large on Bluetooth).
    const at = (time: number) => (startsAt + time + engine.outputLatency() - engine.currentTime()) * 1000;
    if (sounding) setLit(d);
    lights.current = [
      ...played.map((e, i) => setTimeout(() => setLit(sound.lit(q, e.midi, i + (sounding ? 1 : 0), d)), at(e.time))),
      setTimeout(() => setLit(null), at(end(events))),
    ];
  }

  /** Warm-up: hear a choice before committing to it with `answer`. */
  function select(d: string) {
    if (phaseRef.current !== 'answering') return;
    const sound = SOUND[q.kind];
    const preview = sound?.preview?.(q, d);
    if (typeof preview === 'number') engine.playNow(preview, q.timbre ?? 'piano');
    // A longer preview (a chord loop) mustn't overlap the one before it.
    else if (preview) {
      engine.stopAll();
      engine.play(preview, q.timbre ?? 'piano');
    }
    setSelected(d);
  }

  function next() {
    if (phaseRef.current !== 'feedback' || now() - answeredAt.current < (q.kind === 'tap-beat' ? TAP_SETTLE_MS : SETTLE_MS)) return;
    engine.stopAll();
    clearLights();
    setChosen(null);
    setCorrect(null);
    setSelected(null);
    setRevealed(false);
    if (index + 1 >= questions.length) {
      // The device now holds progress worth keeping. Asked here, once per device, because Firefox shows a prompt.
      if (!warmup) void requestPersistence();
      return setPhase('summary');
    }
    // A skill this session has made ready for other instruments hears them from its next question on (#160).
    setQuestions(restage(questions, index + 1, answered, plan, (id) => templateFor(id, anchorMidi)));
    setIndex(index + 1);
    setPhase('listening');
  }

  function replay() {
    if ((phase !== 'answering' && phase !== 'feedback') || !q.prompt.length) return;
    engine.stopAll();
    clearLights();
    // With the cadence: a bare prompt carries no key, and for degree 1 it would equal "play tonic".
    const { startsAt } = engine.play(hidden && !revealed ? q.context : [...q.context, ...q.prompt], q.timbre ?? 'piano');
    cadenceEnd.current = startsAt + end(q.context);
  }

  /** Self-graded kinds: play the target now; the grade buttons follow. */
  function reveal() {
    if (phaseRef.current !== 'answering' || !hidden || revealed) return;
    engine.play(shift(promptOnly(q), Math.max(0, cadenceEnd.current - engine.currentTime())), q.timbre ?? 'piano');
    revealedAt.current = now();
    setRevealed(true);
  }

  function playTonic() {
    if (phase !== 'summary' && q.tonicMidi !== null) engine.playNow(q.tonicMidi, q.timbre ?? 'piano');
  }

  const asked = content.skills.map((k) => k.id).filter((id) => questions.some((x) => x.skillIds.includes(id)));
  const results: SkillResult[] = asked.map((skillId) => {
    const mine = answered.filter((a) => a.skillIds.includes(skillId));
    const graded = mine.filter((a) => a.correct !== null);
    const hummed = mine.filter((a) => a.selfGrade);
    return {
      skillId, correct: graded.filter((a) => a.correct).length, total: graded.length,
      hummed: hummed.length, nailed: hummed.filter((a) => a.selfGrade === 'nailed').length, close: hummed.filter((a) => a.selfGrade === 'close').length,
    };
  });

  // This question is its template's first in the run: a test-out guides it (a bass degree-id differs from a melody one).
  const firstOfTemplate = questions.findIndex((x) => x.templateId === q.templateId) === index;
  /** The templates of the questions before this one, in order. */
  const earlierTemplates = questions.slice(0, index).map((x) => x.templateId);
  const right = answered.filter((a) => a.correct).length;
  /** The template of each wrong answer, in order. */
  const missed = answered.filter((a) => a.correct === false).map((a) => a.templateId);

  return { phase, question: q, index, total: questions.length, firstOfTemplate, earlierTemplates, right, missed, chosen, correct, selected, lit, revealed, saveFailed, replay, reveal, playTonic, select, answer, next, results };
}
