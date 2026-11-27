import { i18n } from '@lingui/core';
import { t } from '@lingui/core/macro';
import { degreeToMidi, resolution, type Degree, type Kind, type NoteEvent, type Question } from '@tonic/engine';
import type { JSX } from 'react';
import type { Phase } from '../practice/usePracticeSession';
import { DegreeAnswer } from './degree-id/DegreeAnswer';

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
  /** The guided first question's lines, while listening and while answering. */
  first(q: Question): { listening: string; answering: string };
  /** The question asked while answering. */
  ask(q: Question): string;
  /** One line on the right answer, shown with the feedback. */
  explain(q: Question, answer: string): string;
}

export interface Sound {
  /** Played after an answer, e.g. how the chosen note resolves home. */
  feedback(q: Question, answer: string, correct: boolean): NoteEvent[];
  /** The answer a feedback note lights. */
  lit(q: Question, midi: number): string;
  /** The note a warm-up choice previews. */
  preview(q: Question, answer: string): number;
}

export const ANSWER_UI: Record<Kind, (props: AnswerProps) => JSX.Element> = { 'degree-id': DegreeAnswer };

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const GAP = 0.5; // seconds between "yours" and the correct resolution
const end = (es: NoteEvent[]) => Math.max(0, ...es.map((e) => e.time + e.duration));

/** Optional: kinds without feedback sound just show the result. */
export const SOUND: Partial<Record<Kind, Sound>> = {
  'degree-id': {
    feedback(q, answer, correct) {
      const mine = resolution(q, answer as Degree);
      return correct ? mine : [...mine, ...resolution(q, q.answer).map((e) => ({ ...e, time: e.time + end(mine) + GAP }))];
    },
    lit: (q, midi) => String(MAJOR.indexOf((((midi - q.tonicMidi) % 12) + 12) % 12) + 1),
    preview: (q, answer) => degreeToMidi(q.key, answer as Degree, q.tonicMidi),
  },
};

// Lines are looked up when called (global i18n), not at import.
export const COACH: Record<Kind, Coach> = {
  'degree-id': {
    first(q) {
      const names: Record<Degree, string> = {
        1: t`home (1)`,
        2: t`the second (2)`,
        3: t`the third (3)`,
        4: t`the fourth (4)`,
        5: t`the fifth (5)`,
        6: t`the sixth (6)`,
        7: t`the seventh (7)`,
      };
      const options = new Intl.ListFormat(i18n.locale, { type: 'disjunction' }).format(q.choices.map((d) => names[d]));
      return {
        listening: t`These chords set the key. Then one note plays.`,
        answering: t`Is it ${options}? Tap an answer to hear it, then Check. Replay plays it all again; Play tonic plays home.`,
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
};
