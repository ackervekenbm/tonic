import type { NoteEvent } from '../events';
import type { Key } from '../theory';
import { DEGREE_ID_GENERATOR_VERSION, generateDegreeId, gradeChoice, type DegreeIdParams, type DegreeIdQuestion, type Timbre } from './degreeId';

export type Kind = 'degree-id';

export interface BaseQuestion {
  kind: Kind; templateId: string; generatorVersion: number; seed: number; params: Record<string, unknown>;
  key: Key | null; tonicMidi: number | null; timbre: Timbre | null;
  context: NoteEvent[]; prompt: NoteEvent[]; skillIds: string[]; answer: string;
}

export type Question = DegreeIdQuestion;

export const KIND_REGISTRY: {
  [K in Kind]: {
    version: number;
    generate(templateId: string, params: unknown, seed: number): Question;
    /** null = self-graded */
    grade(q: Question, answer: string): boolean | null;
  };
} = {
  'degree-id': {
    version: DEGREE_ID_GENERATOR_VERSION,
    generate: (id, params, seed) => generateDegreeId(id, params as DegreeIdParams, seed),
    grade: (q, answer) => gradeChoice(q, answer as DegreeIdQuestion['answer']),
  },
};

export const generate = (t: { id: string; kind: Kind; params: unknown }, seed: number): Question =>
  KIND_REGISTRY[t.kind].generate(t.id, t.params, seed);
