import { contentVersion, loadContent, type ExerciseTemplate } from '@tonic/content';
import {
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
import type { AttemptLog } from '../sync/outbox';

export const content = loadContent();
const version = contentVersion(content);
export const findLesson = (id: string) => content.lessons.find((l) => l.id === id);

export type Phase = 'listening' | 'answering' | 'feedback' | 'summary';
export interface SkillResult {
  skillId: string;
  correct: number;
  total: number;
}

const GAP = 0.5; // seconds between "yours" and the correct resolution
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const end = (es: NoteEvent[]) => Math.max(0, ...es.map((e) => e.time + e.duration));
const shift = (es: NoteEvent[], by: number) => es.map((e) => ({ ...e, time: e.time + by }));
const promptOnly = (q: DegreeIdQuestion) => shift(q.prompt, -q.prompt[0]!.time);
const degreeOf = (q: DegreeIdQuestion, midi: number) =>
  String(MAJOR.indexOf((((midi - q.tonicMidi) % 12) + 12) % 12) + 1) as Degree;

// Round-robin across the lesson's templates, each generated `questionCount` times.
function buildQuestions(lessonId: string, seed: () => number): DegreeIdQuestion[] {
  const lesson = findLesson(lessonId);
  if (!lesson) throw new Error(`unknown lesson ${lessonId}`);
  const templates = lesson.exercises.map((id) => content.templates.find((t) => t.id === id)!) as ExerciseTemplate[];
  const rounds = Math.max(...templates.map((t) => t.questionCount));
  const qs: DegreeIdQuestion[] = [];
  for (let i = 0; i < rounds; i++)
    for (const t of templates) if (i < t.questionCount) qs.push(generateDegreeId(t.id, t.params, seed()));
  return qs;
}

export function usePracticeSession(
  lessonId: string,
  { engine, log, now = Date.now, seed = newSeed }: { engine: AudioEngine; log: AttemptLog; now?: () => number; seed?: () => number },
) {
  const [questions] = useState(() => buildQuestions(lessonId, seed));
  const [index, setIndex] = useState(0);
  const [phase, setPhaseState] = useState<Phase>('listening');
  // The ref is the guard: two taps in one tick both see the same rendered `phase`.
  const phaseRef = useRef<Phase>('listening');
  const setPhase = (p: Phase) => setPhaseState((phaseRef.current = p));
  const [chosen, setChosen] = useState<Degree | null>(null);
  const [lit, setLit] = useState<Degree | null>(null);
  const [answered, setAnswered] = useState<{ skillIds: string[]; correct: boolean }[]>([]);
  const promptEnd = useRef(0);
  const lights = useRef<ReturnType<typeof setTimeout>[]>([]);
  const ready = useSyncExternalStore(engine.subscribe, engine.getState) === 'ready';
  const q = questions[index]!;

  const clearLights = () => {
    lights.current.forEach(clearTimeout);
    lights.current = [];
    setLit(null);
  };

  // Plays the question whenever it is waiting to be heard and sound is available (again, after an interruption).
  useEffect(() => {
    if (!ready || phase !== 'listening') return;
    const prev = questions[index - 1];
    const events = prev && keyId(prev.key) === keyId(q.key) ? promptOnly(q) : [...q.context, ...q.prompt];
    const { endsAt, stop } = engine.play(events, q.timbre);
    const timer = setTimeout(
      () => {
        promptEnd.current = now();
        setPhase('answering');
      },
      (endsAt - engine.currentTime()) * 1000,
    );
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, [ready, phase, index]);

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
    const record: AttemptRecord = {
      id: v7(),
      skillIds: q.skillIds,
      templateId: q.templateId,
      contentVersion: version,
      generatorVersion: q.generatorVersion,
      seed: q.seed,
      params: { ...q.params },
      key: keyId(q.key),
      timbre: q.timbre,
      answer: d,
      correct,
      selfGrade: null,
      latencyMs: Math.max(0, Math.round(t - promptEnd.current)),
      clientTs: new Date(t).toISOString(),
    };
    log.add(record).catch((err: unknown) => console.error('attempt not saved', err));
    setChosen(d);
    setAnswered((a) => [...a, { skillIds: q.skillIds, correct }]);

    const mine = resolution(q, d);
    const events = correct ? mine : [...mine, ...shift(resolution(q, q.answer), end(mine) + GAP)];
    const played = sounding ? events.slice(1) : events;
    engine.play(played, q.timbre);
    // shortcut: lights follow event offsets from now, up to the engine's 50 ms scheduling lead early.
    clearLights();
    if (sounding) setLit(d);
    lights.current = [
      ...played.map((e) => setTimeout(() => setLit(degreeOf(q, e.midi)), e.time * 1000)),
      setTimeout(() => setLit(null), end(events) * 1000),
    ];
  }

  function next() {
    if (phaseRef.current !== 'feedback') return;
    engine.stopAll();
    clearLights();
    setChosen(null);
    if (index + 1 >= questions.length) return setPhase('summary');
    setIndex(index + 1);
    setPhase('listening');
  }

  function replay() {
    if (phase !== 'answering' && phase !== 'feedback') return;
    engine.stopAll();
    engine.play(promptOnly(q), q.timbre);
  }

  function playTonic() {
    if (phase !== 'summary') engine.playNow(q.tonicMidi, q.timbre);
  }

  const lesson = findLesson(lessonId)!;
  const results: SkillResult[] = lesson.skills.map((skillId) => {
    const mine = answered.filter((a) => a.skillIds.includes(skillId));
    return { skillId, correct: mine.filter((a) => a.correct).length, total: mine.length };
  });

  return { phase, question: q, index, total: questions.length, chosen, lit, replay, playTonic, answer, next, results };
}
