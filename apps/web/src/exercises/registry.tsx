import { i18n } from '@lingui/core';
import { t } from '@lingui/core/macro';
import { degreeToMidi, resolution, type Degree, type DegreeIdQuestion, type Kind, type NoteEvent, type NoteNameQuestion, type Question } from '@tonic/engine';
import type { JSX } from 'react';
import { pitchName } from '../components/Keyboard';
import { getNotation } from '../lib/notation';
import type { Phase } from '../practice/usePracticeSession';
import { CompareAnswer } from './compare/CompareAnswer';
import { DegreeAnswer } from './degree-id/DegreeAnswer';
import { displayNoteName, NoteNameAnswer } from './note-name/NoteNameAnswer';
import { StepSizeAnswer } from './step-size/StepSizeAnswer';

/**
 * The web side of an exercise kind. To add a kind: register its generator and grader in the engine
 * (`KIND_REGISTRY`, `exercises/kinds.ts`), then give it an ANSWER_UI and a COACH entry here (SOUND is optional).
 */
export interface AnswerProps {
  q: Question;
  phase: Phase;
  /** Commits the answer. `sounding`: the UI already plays the answer's first feedback note. */
  onAnswer(a: string, sounding?: boolean): void;
  /** Warm-up only: hear a choice before committing it (then `selected` holds it). */
  onPreview?(a: string): void;
  onReplay(): void;
  onTonic(): void;
  selected: string | null;
  chosen: string | null;
  /** Whether `chosen` was right; null before answering. */
  correct: boolean | null;
  /** The answer currently sounding in the feedback, lit in sync with the audio. */
  lit: string | null;
}

export interface Coach {
  /** The guided first question's lines, while listening and while answering. `preview`: a tap only previews, Check commits. */
  first(q: Question, preview: boolean): { listening: string; answering: string };
  /** The question asked while answering. */
  ask(q: Question): string;
  /** One line on the right answer, shown with the feedback. */
  explain(q: Question, answer: string): string;
  /** The answer as the feedback names it ("Not quite: it was …"); the answer string itself without this. */
  name?(answer: string): string;
}

export interface Sound {
  /** Played after an answer, e.g. how the chosen note resolves home. */
  feedback(q: Question, answer: string, correct: boolean): NoteEvent[];
  /** The answer a feedback note lights. */
  lit(q: Question, midi: number): string;
  /** The note a warm-up choice previews. Without it the warm-up commits on tap, as scored questions do. */
  preview?(q: Question, answer: string): number;
}

export const ANSWER_UI: Record<Kind, (props: AnswerProps) => JSX.Element> = {
  'degree-id': DegreeAnswer,
  compare: CompareAnswer,
  'step-size': StepSizeAnswer,
  'note-name': NoteNameAnswer,
};

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const GAP = 0.5; // seconds between "yours" and the correct resolution
const end = (es: NoteEvent[]) => Math.max(0, ...es.map((e) => e.time + e.duration));
// After answering, hear the two notes again.
const twoNotes: Sound = { feedback: (q) => q.prompt.map((e) => ({ ...e, time: e.time - q.prompt[0]!.time })), lit: (q) => q.answer };
const span = (q: Question) => Math.abs(q.prompt[1]!.midi - q.prompt[0]!.midi);
// One spelling for a black key: the sharp going up, the flat going down.
const spelled = (midi: number, up: boolean) => {
  const [sharp, flat] = pitchName(midi, getNotation()).split(' / ');
  return (up ? sharp : flat) ?? sharp!;
};

/** Optional: kinds without feedback sound just show the result. */
export const SOUND: Partial<Record<Kind, Sound>> = {
  'degree-id': {
    feedback(q, answer, correct) {
      const d = q as DegreeIdQuestion;
      const mine = resolution(d, answer as Degree);
      return correct ? mine : [...mine, ...resolution(d, d.answer).map((e) => ({ ...e, time: e.time + end(mine) + GAP }))];
    },
    lit: (q, midi) => String(MAJOR.indexOf((((midi - q.tonicMidi!) % 12) + 12) % 12) + 1),
    preview: (q, answer) => degreeToMidi(q.key!, answer as Degree, q.tonicMidi!),
  },
  compare: twoNotes,
  'step-size': twoNotes,
  // The marked key, heard once.
  'note-name': { feedback: (q) => [{ midi: (q as NoteNameQuestion).midi, time: 0, duration: 1, velocity: 0.8 }], lit: (q) => q.answer },
};

// Lines are looked up when called (global i18n), not at import.
export const COACH: Record<Kind, Coach> = {
  'degree-id': {
    first(q, preview) {
      const names: Record<Degree, string> = {
        1: t`home (1)`,
        2: t`the second (2)`,
        3: t`the third (3)`,
        4: t`the fourth (4)`,
        5: t`the fifth (5)`,
        6: t`the sixth (6)`,
        7: t`the seventh (7)`,
      };
      const options = new Intl.ListFormat(i18n.locale, { type: 'disjunction' }).format((q as DegreeIdQuestion).choices.map((d) => names[d]));
      return {
        listening: t`These chords set the key. Then one note plays.`,
        answering: preview
          ? t`Is it ${options}? Tap an answer to hear it, then Check. Replay plays it all again; Play tonic plays home.`
          : t`Is it ${options}? Tap your answer. Replay plays it all again; Play tonic plays home.`,
      };
    },
    ask: () => t`Which degree was it?`,
    /** How the answer resolves home; mirrors `resolution()` in the engine (2-4 walk down, 5-7 climb up). */
    explain: (_q, answer) =>
      ({
        '1': t`1 is home: nothing left to resolve.`,
        '2': t`2 steps down to 1: hear it settle.`,
        '3': t`3 walks down through 2 to home.`,
        '4': t`4 walks down through 3 and 2 to home.`,
        '5': t`5 climbs through 6 and 7 up to home: hear how it pulls there.`,
        '6': t`6 climbs through 7 up to home.`,
        '7': t`7 leans straight up into home.`,
      })[answer as Degree],
  },
  compare: {
    first: () => ({
      listening: t`Two notes play, one after the other.`,
      answering: t`Was the second note higher or lower than the first? Tap Higher or Lower. Replay plays both notes again.`,
    }),
    ask: () => t`Was the second note higher or lower?`,
    // How far, without "half steps": this kind comes before the lesson that names them.
    explain: (q, answer) => {
      const dir = answer === 'higher' ? t`The second note was higher.` : t`The second note was lower.`;
      const n = span(q);
      return n <= 2 ? `${dir} ${t`A small step.`}` : n >= 7 ? `${dir} ${t`A big jump.`}` : dir;
    },
    name: (answer) => (answer === 'higher' ? t`higher` : t`lower`),
  },
  'step-size': {
    first: () => ({
      listening: t`Two neighbouring notes play.`,
      answering: t`A half step is the very next key; a whole step skips one key. Which was it? Replay plays both notes again.`,
    }),
    ask: () => t`Half step or whole step?`,
    explain: (q, answer) => {
      const [x, y] = q.prompt.map((e) => e.midi) as [number, number];
      const a = spelled(x, y > x), b = spelled(y, y > x);
      return answer === 'half' ? t`${a} to ${b} is a half step: no key between them.` : t`${a} to ${b} is a whole step: one key between them.`;
    },
    name: (answer) => (answer === 'half' ? t`a half step` : t`a whole step`),
  },
  'note-name': {
    first: () => ({
      listening: t`One key on the keyboard has a dot.`,
      answering: t`Which note is the key with the dot? Tap its name; then you hear it.`,
    }),
    ask: () => t`Which note has the dot?`,
    explain: (_q, answer) => t`That key is ${displayNoteName(answer)}.`,
    name: displayNoteName,
  },
};
