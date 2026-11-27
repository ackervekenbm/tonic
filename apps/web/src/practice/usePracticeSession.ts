import { contentVersion, loadContent, type ExerciseTemplate } from '@tonic/content';
import {
  degreeToMidi,
  generateDegreeId,
  gradeChoice,
  keyId,
  newSeed,
  resolution,
  type AudioEngine,
  type Degree,
  type DegreeIdQuestion,
  type NoteEvent,
} from '@tonic/engine';
import type { AttemptRecord } from '@tonic/shared';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { v7 } from 'uuid';
import { useAudioChecked } from '../lib/audioCheck';
import { requestPersistence } from '../lib/persist';
import type { AttemptLog } from '../sync/outbox';
import type { PlanItem } from './plan';

export const content = loadContent();
const version = contentVersion(content);
export const findLesson = (id: string) => content.lessons.find((l) => l.id === id);

export const WARMUP_COUNT = 5;
export const FIRST_SESSION_COUNT = 10;

export type Phase = 'listening' | 'answering' | 'feedback' | 'summary';
export interface SkillResult {
  skillId: string;
  correct: number;
  total: number;
}

const MAX_LATENCY_MS = 600_000; // AttemptRecord.latencyMs limit
const GAP = 0.5; // seconds between "yours" and the correct resolution
const SETTLE_MS = 400; // next() ignores taps this soon after answer(): the second tap of a double tap
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const end = (es: NoteEvent[]) => Math.max(0, ...es.map((e) => e.time + e.duration));
const shift = (es: NoteEvent[], by: number) => es.map((e) => ({ ...e, time: e.time + by }));
const promptOnly = (q: DegreeIdQuestion) => shift(q.prompt, -q.prompt[0]!.time);
const degreeOf = (q: DegreeIdQuestion, midi: number) =>
  String(MAJOR.indexOf((((midi - q.tonicMidi) % 12) + 12) % 12) + 1) as Degree;

// Round-robin across the plan's templates, each generated `count` times.
function buildQuestions(plan: PlanItem[], seed: () => number): DegreeIdQuestion[] {
  const templates = plan.map(({ templateId }) => {
    const t = content.templates.find((t) => t.id === templateId);
    if (!t) throw new Error(`unknown template ${templateId}`);
    return t as ExerciseTemplate;
  });
  const qs: DegreeIdQuestion[] = [];
  for (let i = 0; i < Math.max(0, ...plan.map((p) => p.count)); i++)
    plan.forEach(
      (p, j) =>
        i < p.count &&
        qs.push(generateDegreeId(templates[j]!.id, { ...templates[j]!.params, timbres: p.timbres ?? templates[j]!.params.timbres }, seed())),
    );
  return qs;
}

export function usePracticeSession(
  plan: PlanItem[],
  {
    engine,
    log,
    now = Date.now,
    seed = newSeed,
    warmup = false,
  }: { engine: AudioEngine; log: AttemptLog; now?: () => number; seed?: () => number; warmup?: boolean },
) {
  const [questions] = useState(() => buildQuestions(plan, seed));
  const [index, setIndex] = useState(0);
  const [phase, setPhaseState] = useState<Phase>('listening');
  // The ref is the guard: two taps in one tick both see the same rendered `phase`.
  const phaseRef = useRef<Phase>('listening');
  const setPhase = (p: Phase) => setPhaseState((phaseRef.current = p));
  const [chosen, setChosen] = useState<Degree | null>(null);
  const [selected, setSelected] = useState<Degree | null>(null);
  const [lit, setLit] = useState<Degree | null>(null);
  const [answered, setAnswered] = useState<{ skillIds: string[]; correct: boolean }[]>([]);
  const [saveFailed, setSaveFailed] = useState(false);
  const promptOnset = useRef(0);
  const answeredAt = useRef(0);
  // After an interruption the listener has lost the key, so the next playback includes the cadence.
  const forceCadence = useRef(false);
  const lights = useRef<ReturnType<typeof setTimeout>[]>([]);
  // Sound counts as available only once the learner has confirmed they can hear it (the audio check).
  const checked = useAudioChecked();
  const ready = useSyncExternalStore(engine.subscribe, engine.getState) === 'ready' && checked;
  const q = questions[index]!;

  const clearLights = () => {
    lights.current.forEach(clearTimeout);
    lights.current = [];
    setLit(null);
  };

  // Lost sound before answering (e.g. the tab went to the background): hear the question again after resume.
  useEffect(() => {
    if (ready || (phaseRef.current !== 'answering' && phaseRef.current !== 'listening')) return;
    forceCadence.current = true;
    setPhase('listening');
  }, [ready]);

  // Plays the question when it is waiting to be heard and sound is available. Not keyed on `phase`, so
  // opening the answer pad at the prompt's onset doesn't cut the prompt off.
  useEffect(() => {
    if (!ready || phaseRef.current !== 'listening') return;
    const prev = questions[index - 1];
    const cadence = forceCadence.current || !prev || keyId(prev.key) !== keyId(q.key);
    forceCadence.current = false;
    const events = cadence ? [...q.context, ...q.prompt] : promptOnly(q);
    const { startsAt, stop } = engine.play(events, q.timbre);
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
  function answer(d: Degree, sounding = false) {
    if (phaseRef.current !== 'answering') return;
    setPhase('feedback');
    const correct = gradeChoice(q, d);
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
        params: { ...q.params },
        key: keyId(q.key),
        // The engine plays piano requests on the synth until (or unless) the samples load.
        timbre: q.timbre === 'piano' && !engine.pianoAvailable() ? 'synth' : q.timbre,
        answer: d,
        correct,
        selfGrade: null,
        latencyMs: Math.min(MAX_LATENCY_MS, Math.max(0, Math.round(t - promptOnset.current))),
        clientTs: new Date(t).toISOString(),
      };
      log.add(record).catch((err: unknown) => {
        console.error('attempt not saved', err);
        setSaveFailed(true);
      });
    }
    setChosen(d);
    setAnswered((a) => [...a, { skillIds: q.skillIds, correct }]);

    const mine = resolution(q, d);
    const events = correct ? mine : [...mine, ...shift(resolution(q, q.answer), end(mine) + GAP)];
    const played = sounding ? events.slice(1) : events;
    const { startsAt } = engine.play(played, q.timbre);
    const at = (time: number) => (startsAt + time - engine.currentTime()) * 1000;
    clearLights();
    if (sounding) setLit(d);
    lights.current = [
      ...played.map((e) => setTimeout(() => setLit(degreeOf(q, e.midi)), at(e.time))),
      setTimeout(() => setLit(null), at(end(events))),
    ];
  }

  /** Warm-up: hear a choice before committing to it with `answer`. */
  function select(d: Degree) {
    if (phaseRef.current !== 'answering') return;
    engine.playNow(degreeToMidi(q.key, d, q.tonicMidi), q.timbre);
    setSelected(d);
  }

  function next() {
    if (phaseRef.current !== 'feedback' || now() - answeredAt.current < SETTLE_MS) return;
    engine.stopAll();
    clearLights();
    setChosen(null);
    setSelected(null);
    if (index + 1 >= questions.length) {
      // The device now holds progress worth keeping. Asked here, once per device, because Firefox shows a prompt.
      if (!warmup) void requestPersistence();
      return setPhase('summary');
    }
    setIndex(index + 1);
    setPhase('listening');
  }

  function replay() {
    if (phase !== 'answering' && phase !== 'feedback') return;
    engine.stopAll();
    clearLights();
    // With the cadence: a bare prompt carries no key, and for degree 1 it would equal "play tonic".
    engine.play([...q.context, ...q.prompt], q.timbre);
  }

  function playTonic() {
    if (phase !== 'summary') engine.playNow(q.tonicMidi, q.timbre);
  }

  const asked = content.skills.map((k) => k.id).filter((id) => questions.some((x) => x.skillIds.includes(id)));
  const results: SkillResult[] = asked.map((skillId) => {
    const mine = answered.filter((a) => a.skillIds.includes(skillId));
    return { skillId, correct: mine.filter((a) => a.correct).length, total: mine.length };
  });

  return { phase, question: q, index, total: questions.length, chosen, selected, lit, saveFailed, replay, playTonic, select, answer, next, results };
}
