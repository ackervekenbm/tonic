// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import type { NoteEvent } from '../events';
import type { Key } from '../theory';
import { CHORD_ID_GENERATOR_VERSION, chordSkill, generateChordId, type ChordIdParams, type ChordIdQuestion } from './chordId';
import { COMPARE_GENERATOR_VERSION, generateCompare, type CompareParams, type CompareQuestion } from './compare';
import { DEGREE_ID_GENERATOR_VERSION, degreeSkill, generateDegreeId, gradeChoice, type DegreeIdParams, type DegreeIdQuestion, type Timbre } from './degreeId';
import { DICTATION_GENERATOR_VERSION, generateDictation, type DictationParams, type DictationQuestion } from './dictation';
import { HUM_GENERATOR_VERSION, generateHum, type HumParams, type HumQuestion } from './hum';
import { KEY_SIGNATURE_GENERATOR_VERSION, generateKeySignature, keySignatureSkill, type KeySignatureParams, type KeySignatureQuestion } from './keySignature';
import { MODE_ID_GENERATOR_VERSION, generateModeId, modeSkill, type ModeIdParams, type ModeIdQuestion } from './modeId';
import { NOTE_NAME_GENERATOR_VERSION, generateNoteName, type NoteNameParams, type NoteNameQuestion } from './noteName';
import { generateTonicName, TONIC_NAME_GENERATOR_VERSION, type TonicNameParams, type TonicNameQuestion } from './tonicName';
import { generateTapBeat, gradeTap, TAP_BEAT_GENERATOR_VERSION, tapSkill, type TapBeatParams, type TapBeatQuestion } from './tapBeat';
import { TRIAD_QUALITY_GENERATOR_VERSION, generateTriadQuality, triadSkill, type TriadQualityParams, type TriadQualityQuestion } from './triadQuality';
import { PROGRESSION_ID_GENERATOR_VERSION, generateProgressionId, progressionSkill, type ProgressionIdParams, type ProgressionIdQuestion } from './progressionId';
import { MODULATION_GENERATOR_VERSION, generateModulation, modulationSkill, type ModulationParams, type ModulationQuestion } from './modulation';
import { STEP_SIZE_GENERATOR_VERSION, generateStepSize, type StepSizeParams, type StepSizeQuestion } from './stepSize';

export type Kind = 'degree-id' | 'compare' | 'step-size' | 'note-name' | 'chord-id' | 'key-signature' | 'hum' | 'dictation' | 'tonic-name' | 'tap-beat' | 'mode-id' | 'triad-quality' | 'progression-id' | 'modulation';

export interface BaseQuestion {
  kind: Kind; templateId: string; generatorVersion: number; seed: number; params: Record<string, unknown>;
  key: Key | null; tonicMidi: number | null; timbre: Timbre | null;
  context: NoteEvent[]; prompt: NoteEvent[]; skillIds: string[]; answer: string;
}

export type Question = DegreeIdQuestion | CompareQuestion | StepSizeQuestion | NoteNameQuestion | ChordIdQuestion | KeySignatureQuestion | HumQuestion | DictationQuestion | TonicNameQuestion | TapBeatQuestion | ModeIdQuestion | TriadQualityQuestion | ProgressionIdQuestion | ModulationQuestion;

export const KIND_REGISTRY: {
  [K in Kind]: {
    version: number;
    generate(templateId: string, params: unknown, seed: number): Question;
    /** null = self-graded */
    grade(q: Question, answer: string): boolean | null;
    /** Every skill a template with these params can ask. */
    skills(params: unknown): string[];
    /** The learner grades themselves (`grade` is null): never in a test-out, and the prompt waits for Reveal. */
    selfGraded?: true;
    /** false: never asked in a test-out (it needs something the course itself teaches first, e.g. the learner's anchor). */
    testOut?: false;
  };
} = {
  'degree-id': {
    version: DEGREE_ID_GENERATOR_VERSION,
    generate: (id, params, seed) => generateDegreeId(id, params as DegreeIdParams, seed),
    grade: (q, answer) => gradeChoice(q as DegreeIdQuestion, answer as DegreeIdQuestion['answer']),
    skills: (params) => {
      const p = params as DegreeIdParams;
      return p.skill ? [p.skill] : p.degrees.map((d) => degreeSkill(p, d));
    },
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
  'chord-id': {
    version: CHORD_ID_GENERATOR_VERSION,
    generate: (id, params, seed) => generateChordId(id, params as ChordIdParams, seed),
    grade: (q, answer) => answer === q.answer,
    skills: (params) => (params as ChordIdParams).chords.map((c) => chordSkill(c, (params as ChordIdParams).mode)),
  },
  'key-signature': {
    version: KEY_SIGNATURE_GENERATOR_VERSION,
    generate: (id, params, seed) => generateKeySignature(id, params as KeySignatureParams, seed),
    grade: (q, answer) => answer === q.answer,
    skills: (params) => [keySignatureSkill(params as KeySignatureParams)],
  },
  hum: {
    version: HUM_GENERATOR_VERSION,
    generate: (id, params, seed) => generateHum(id, params as HumParams, seed),
    grade: () => null,
    skills: (params) => {
      const p = params as HumParams;
      return 'anchor' in p ? ['anchor.recall'] : p.degrees.map((d) => `degree.${d}.${p.mode ?? 'major'}`);
    },
    selfGraded: true,
  },
  dictation: {
    version: DICTATION_GENERATOR_VERSION,
    generate: (id, params, seed) => generateDictation(id, params as DictationParams, seed),
    grade: (q, answer) => answer === q.answer,
    skills: (params) => [(params as DictationParams).skill],
  },
  'tonic-name': {
    version: TONIC_NAME_GENERATOR_VERSION,
    generate: (id, params, seed) => generateTonicName(id, params as TonicNameParams, seed),
    grade: (q, answer) => answer === q.answer,
    skills: () => ['anchor.tonic-name'],
    testOut: false,
  },
  // Timing needs a calibrated device, which a test-out can't assume.
  'tap-beat': {
    version: TAP_BEAT_GENERATOR_VERSION,
    generate: (id, params, seed) => generateTapBeat(id, params as TapBeatParams, seed),
    grade: (q, answer) => gradeTap(q as TapBeatQuestion, answer),
    skills: (params) => [tapSkill(params as TapBeatParams)],
    testOut: false,
  },
  'mode-id': {
    version: MODE_ID_GENERATOR_VERSION,
    generate: (id, params, seed) => generateModeId(id, params as ModeIdParams, seed),
    grade: (q, answer) => answer === q.answer,
    skills: (params) => [modeSkill((params as ModeIdParams).modes)],
  },
  'triad-quality': {
    version: TRIAD_QUALITY_GENERATOR_VERSION,
    generate: (id, params, seed) => generateTriadQuality(id, params as TriadQualityParams, seed),
    grade: (q, answer) => answer === q.answer,
    skills: (params) => (params as TriadQualityParams).qualities.map(triadSkill),
  },
  'progression-id': {
    version: PROGRESSION_ID_GENERATOR_VERSION,
    generate: (id, params, seed) => generateProgressionId(id, params as ProgressionIdParams, seed),
    grade: (q, answer) => answer === q.answer,
    skills: (params) => (params as ProgressionIdParams).choices.map((c) => progressionSkill((params as ProgressionIdParams).set, c)),
  },
  modulation: {
    version: MODULATION_GENERATOR_VERSION,
    generate: (id, params, seed) => generateModulation(id, params as ModulationParams, seed),
    grade: (q, answer) => answer === q.answer,
    skills: (params) => (params as ModulationParams).moves.map(modulationSkill),
  },
};

export const generate = (t: { id: string; kind: Kind; params: unknown }, seed: number): Question =>
  KIND_REGISTRY[t.kind].generate(t.id, t.params, seed);
