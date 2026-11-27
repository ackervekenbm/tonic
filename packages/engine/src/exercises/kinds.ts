import type { NoteEvent } from '../events';
import type { Key } from '../theory';
import { COMPARE_GENERATOR_VERSION, generateCompare, type CompareParams, type CompareQuestion } from './compare';
import { DEGREE_ID_GENERATOR_VERSION, generateDegreeId, gradeChoice, type DegreeIdParams, type DegreeIdQuestion, type Timbre } from './degreeId';
import { NOTE_NAME_GENERATOR_VERSION, generateNoteName, type NoteNameParams, type NoteNameQuestion } from './noteName';
import { STEP_SIZE_GENERATOR_VERSION, generateStepSize, type StepSizeParams, type StepSizeQuestion } from './stepSize';

export type Kind = 'degree-id' | 'compare' | 'step-size' | 'note-name';

export interface BaseQuestion {
  kind: Kind; templateId: string; generatorVersion: number; seed: number; params: Record<string, unknown>;
  key: Key | null; tonicMidi: number | null; timbre: Timbre | null;
  context: NoteEvent[]; prompt: NoteEvent[]; skillIds: string[]; answer: string;
}

export type Question = DegreeIdQuestion | CompareQuestion | StepSizeQuestion | NoteNameQuestion;

export const KIND_REGISTRY: {
  [K in Kind]: {
    version: number;
    generate(templateId: string, params: unknown, seed: number): Question;
    /** null = self-graded */
    grade(q: Question, answer: string): boolean | null;
    /** Every skill a template with these params can ask. */
    skills(params: unknown): string[];
  };
} = {
  'degree-id': {
    version: DEGREE_ID_GENERATOR_VERSION,
    generate: (id, params, seed) => generateDegreeId(id, params as DegreeIdParams, seed),
    grade: (q, answer) => gradeChoice(q as DegreeIdQuestion, answer as DegreeIdQuestion['answer']),
    skills: (params) => (params as DegreeIdParams).degrees.map((d) => `degree.${d}.major`),
  },
  compare: {
    version: COMPARE_GENERATOR_VERSION,
    generate: (id, params, seed) => generateCompare(id, params as CompareParams, seed),
    grade: (q, answer) => answer === q.answer,
    skills: () => ['pitch.direction'],
  },
  'step-size': {
    version: STEP_SIZE_GENERATOR_VERSION,
    generate: (id, params, seed) => generateStepSize(id, params as StepSizeParams, seed),
    grade: (q, answer) => answer === q.answer,
    skills: () => ['step.half', 'step.whole'],
  },
  'note-name': {
    version: NOTE_NAME_GENERATOR_VERSION,
    generate: (id, params, seed) => generateNoteName(id, params as NoteNameParams, seed),
    grade: (q, answer) => answer === q.answer,
    skills: (params) => [`notes.${(params as NoteNameParams).set}`],
  },
};

export const generate = (t: { id: string; kind: Kind; params: unknown }, seed: number): Question =>
  KIND_REGISTRY[t.kind].generate(t.id, t.params, seed);
