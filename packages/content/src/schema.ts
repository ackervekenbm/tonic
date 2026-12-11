// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { z } from 'zod';
import { CHORD_ROMANS, MODULATION_MOVES, PROGRESSIONS, QUALITIES, ROMANS, chordSkill, type Degree, type Mode, type ModulationMove, type Quality, type Roman } from '@tonic/engine';

const id = z.string().regex(/^[a-z0-9]+(?:[-.][a-z0-9]+)*$/);

const degree = z.enum(['1', '2', '3', '4', '5', '6', '7']);
// Piano is where every skill starts (timbre staging), so each template offers it.
const timbres = z.array(z.enum(['piano', 'synth', 'organ', 'pluck'])).refine((ts) => ts.includes('piano'), 'timbres must include piano');
const midi = z.number().int().min(0).max(127);
// No `mode` is major.
const mode = z.enum(['major', 'minor', 'mixolydian', 'dorian']).optional();
const inMode = (r: Roman, m: Mode | undefined) => CHORD_ROMANS[m ?? 'major'].includes(r);
const move = z.enum(MODULATION_MOVES as [ModulationMove, ...ModulationMove[]]);
const style = z.enum(['pop', 'ballad']);
const tonic = z.number().int().min(0).max(11).optional();
const register = z.tuple([midi, midi]).refine(([lo, hi]) => hi - lo >= 12, 'register must span at least an octave');
const paramsSchema = z
  .object({ mode, degrees: z.array(degree).min(1), timbres, register, voice: z.enum(['melody', 'bass']).optional(), skill: id.optional() })
  .refine((p) => p.voice !== 'bass' || p.register[0] >= 40, 'a bass template needs register[0] >= 40');

const page = z.discriminatedUnion('type', [
  z.object({ type: z.literal('text'), paragraphs: z.array(z.string().min(1)).min(1) }),
  z.object({
    type: z.literal('example'),
    label: z.string().min(1),
    play: z.union([
      z.literal('cadence'),
      // A cadence in a mode (none: major), as the `mode` below on degrees and phrases: keys drawn from that mode.
      // `natural` (minor): Aeolian's i–♭VII–iv–i instead of i–iv–V–i, here and before degrees.
      z.object({ cadence: z.literal(true), mode, natural: z.literal(true).optional() }),
      // Degrees after a cadence; the line only rises, so a 1 after 7 is home an octave up. `bass`: an octave lower.
      // `anchor`: then the learner's anchor note, to hear how far home is from it. `tonic`: that one key (0 = C), e.g. to
      // compare parallel or relative keys, instead of `keys` random ones.
      z.object({ degrees: z.array(degree).min(1), keys: z.number().int().min(1).max(4).optional(), voice: z.literal('bass').optional(), anchor: z.literal(true).optional(), mode, tonic, natural: z.literal(true).optional() }),
      // A melody after a cadence, in the order given, each degree in the octave above the tonic; `octaves` moves notes
      // an octave down (−1, the 5 below home) or up (1, the high 1), as dictation phrases range.
      // `drone`: no cadence, a low home held under the phrase instead (as mode-id's phrase questions play it).
      // `natural` (minor): after Aeolian's i–♭VII–iv–i, as on degrees.
      z.object({
        phrase: z.array(degree).min(1), keys: z.number().int().min(1).max(4).optional(), mode, tonic, drone: z.literal(true).optional(),
        octaves: z.array(z.number().int().min(-1).max(1)).optional(), natural: z.literal(true).optional(),
      }).refine((p) => !p.octaves || p.octaves.length === p.phrase.length, 'octaves: one per note'),
      // Each chord on its own after a cadence.
      z.object({ chords: z.array(z.enum(ROMANS)).min(1), keys: z.number().int().min(1).max(4).optional() }),
      // A triad on `root` as triad-quality plays it (root, third and fifth one by one, then held), no key.
      z.object({ triad: z.object({ root: midi, quality: z.enum(QUALITIES as [Quality, ...Quality[]]) }) }),
      // Fixed pitches on piano, no cadence: for lessons before keys and degrees. `chord`: held under them all.
      z.object({ notes: z.array(midi).min(1), chord: z.array(midi).min(1).optional() }),
      // A tap-beat groove on piano (a count-in bar of clicks, then kick, clicks and a melody), to listen to before tapping.
      // `arrangement`: the band groove instead (tap-beat's `groove: 'arrangement'`, so 60–140 bpm).
      z.object({
        groove: z.object({ bpm: z.number().int().min(40).max(200), bars: z.number().int().min(2).max(9), arrangement: z.literal(true).optional() })
          .refine((g) => !g.arrangement || (g.bpm >= 60 && g.bpm <= 140), 'an arrangement groove plays 60–140 bpm'),
      }),
      // A full-band loop (engine `arrangement`), one chord a bar, in `keys` random keys of `mode` or in `tonic`'s key.
      z.object({
        arrangement: z.object({
          progression: z.array(z.enum(ROMANS)).min(1), bpm: z.number().int().min(60).max(140), bars: z.number().int().min(1).max(8),
          style: z.enum(['pop', 'ballad']), keys: z.number().int().min(1).max(4).optional(), mode, tonic,
        }).refine(({ progression, mode }) => progression.every((r) => inMode(r, mode)), 'progression: only chords true in the mode (CHORD_ROMANS)'),
      }),
      // A key change as the modulation exercise plays it (engine `modulationMaterial`), from a random major key.
      z.object({ modulation: z.object({ move, bpm: z.number().int().min(60).max(140), style }) }),
    ]),
  }),
  z.object({ type: z.literal('figure'), figure: z.enum(['circle-of-fifths', 'keyboard', 'major-scale', 'minor-scale', 'diatonic-chords']), lit: z.array(midi).optional() }),
  // Choose (and hear) the learner's anchor note.
  z.object({ type: z.literal('anchor-picker') }),
  // Calibrate this device's tap timing (or see it, and recalibrate).
  z.object({ type: z.literal('tap-calibration') }),
  // A card sending the learner to the Song lab with a task (not scored).
  z.object({ type: z.literal('song-lab'), task: z.enum(['find-home', 'find-notes', 'major-or-minor', 'which-loop', 'full-workflow', 'check-analyser']) }),
]);

const questionCount = z.number().int().positive();
const degreeIdTemplate = z.object({ id, kind: z.literal('degree-id'), params: paramsSchema, questionCount });
const compareTemplate = z.object({
  id, kind: z.literal('compare'), questionCount,
  // Intervals up to an octave always fit the register, which spans one.
  params: z.object({ intervals: z.tuple([z.number().int().min(1), z.number().int().max(12)]).refine(([a, b]) => a <= b, 'intervals: min ≤ max'), register, timbres }),
});
const stepSizeTemplate = z.object({ id, kind: z.literal('step-size'), questionCount, params: z.object({ register, timbres }) });
const noteNameTemplate = z.object({
  id, kind: z.literal('note-name'), questionCount,
  // The Keyboard lays black keys out from the white ones, so it starts on a white key.
  params: z.object({ set: z.enum(['naturals', 'accidentals']), range: register.refine(([lo]) => ![1, 3, 6, 8, 10].includes(lo % 12), 'range must start on a white key') }),
});
const chordIdTemplate = z.object({
  id, kind: z.literal('chord-id'), questionCount,
  // Unique by skill: in minor and Dorian I and i are the same chord.
  params: z
    .object({ chords: z.array(z.enum(ROMANS)).min(2), mode, register, timbres })
    .refine(({ chords, mode }) => new Set(chords.map((c) => chordSkill(c, mode))).size === chords.length, 'chords must be unique')
    .refine(({ chords, mode }) => chords.every((c) => inMode(c, mode)), 'chords: only chords true in the mode (CHORD_ROMANS)'),
});
const triadQualityTemplate = z.object({
  id, kind: z.literal('triad-quality'), questionCount,
  params: z.object({ qualities: z.array(z.enum(QUALITIES as [string, ...string[]])).min(2).refine((qs) => new Set(qs).size === qs.length, 'qualities must be unique'), register, timbres }),
});
const keySignatureTemplate = z.object({ id, kind: z.literal('key-signature'), questionCount, params: z.object({ keys: z.literal('all'), mode: z.enum(['major', 'minor']).optional() }) });
// `anchor`: hum the learner's anchor note (no key, piano only).
const humTemplate = z.object({
  id, kind: z.literal('hum'), questionCount,
  params: z.union([z.object({ degrees: z.array(degree).min(1), register, timbres, mode }), z.object({ anchor: z.literal(true) })]),
});
const tonicNameTemplate = z.object({ id, kind: z.literal('tonic-name'), questionCount, params: z.object({ register, timbres }) });
// `bars`: the whole groove, bar 1 a count-in; at least one two-bar phrase after it. `groove: 'arrangement'`: the band
// instead, which has no melody (so no phrase ends) and plays only 60–140 bpm.
const tapBeatTemplate = z.object({
  id, kind: z.literal('tap-beat'), questionCount,
  params: z.object({
    target: z.enum(['beat', 'downbeat', 'phrase-end']),
    bpm: z.tuple([z.number().int().min(40), z.number().int().max(200)]).refine(([a, b]) => a <= b, 'bpm: min ≤ max'),
    bars: z.number().int().min(3).max(9),
    register, timbres,
    groove: z.enum(['click', 'arrangement']).optional(),
  })
    .refine((p) => p.groove !== 'arrangement' || p.target !== 'phrase-end', 'an arrangement groove has no phrase ends')
    .refine((p) => p.groove !== 'arrangement' || (p.bpm[0] >= 60 && p.bpm[1] <= 140), 'an arrangement groove plays 60–140 bpm'),
});
// Choices from one set (so all the same length), unique; arrangements only play 60–140 bpm.
const progressionIdTemplate = z.object({
  id, kind: z.literal('progression-id'), questionCount,
  params: z
    .object({
      set: z.enum(['loops', 'cadences', 'borrowed']),
      choices: z.array(z.string()).min(2).refine((cs) => new Set(cs).size === cs.length, 'choices must be unique'),
      bpm: z.tuple([z.number().int().min(60), z.number().int().max(140)]).refine(([a, b]) => a <= b, 'bpm: min ≤ max'),
      style: z.enum(['pop', 'ballad']),
      timbres,
    })
    .refine(({ set, choices }) => choices.every((c) => c in PROGRESSIONS[set]), 'choices must be progressions of the set'),
});
// Two or more distinct moves; arrangements only play 60–140 bpm.
const modulationTemplate = z.object({
  id, kind: z.literal('modulation'), questionCount,
  params: z.object({
    moves: z.array(move).min(2).refine((ms) => new Set(ms).size === ms.length, 'moves must be unique'),
    bpm: z.tuple([z.number().int().min(60), z.number().int().max(140)]).refine(([a, b]) => a <= b, 'bpm: min ≤ max'),
    style, timbres,
  }),
});
const modeIdTemplate = z.object({
  id, kind: z.literal('mode-id'), questionCount,
  params: z.object({
    modes: z.array(z.enum(['major', 'minor', 'mixolydian', 'dorian'])).min(2).refine((ms) => new Set(ms).size === ms.length, 'modes must be unique'),
    material: z.enum(['cadence', 'phrase', 'arrangement']),
    register, timbres,
  }),
});
// The skill's length band (pentatonic: any), every degree within maxLeap of the next, and 1 there when a phrase starts or ends on it.
const SKILL_LENGTHS = { 'melody.short': [4, 5], 'melody.medium': [5, 8], 'melody.long': [9, 16], 'melody.pentatonic': [3, 16], 'melody.pentatonic.minor': [3, 16] } as const;
const dictationTemplate = z.object({
  id, kind: z.literal('dictation'), questionCount,
  params: z.object({
    length: z.tuple([z.number().int().min(3), z.number().int().max(16)]).refine(([a, b]) => a <= b, 'length: min ≤ max'),
    degrees: z.array(degree).min(2).refine((ds) => new Set(ds).size === ds.length, 'degrees must be unique'),
    start: z.enum(['tonic', 'any']),
    maxLeap: z.number().int().min(1).max(6),
    register, timbres,
    skill: z.enum(['melody.short', 'melody.medium', 'melody.long', 'melody.pentatonic', 'melody.pentatonic.minor']),
    mode,
  })
    .refine(({ skill, length: [a, b] }) => a >= SKILL_LENGTHS[skill][0] && b <= SKILL_LENGTHS[skill][1], 'length outside the skill\'s band')
    .refine(({ degrees, maxLeap }) => degrees.map(Number).sort((a, b) => a - b).every((d, i, ds) => !i || d - ds[i - 1]! <= maxLeap), 'every degree must be within maxLeap of the next')
    .refine(({ skill, degrees }) => skill !== 'melody.pentatonic' || degrees.every((d) => ['1', '2', '3', '5', '6'].includes(d)), 'pentatonic degrees are 1, 2, 3, 5 and 6')
    .refine(({ skill, degrees, mode }) => skill !== 'melody.pentatonic.minor' || (mode === 'minor' && degrees.every((d) => ['1', '3', '4', '5', '7'].includes(d))), 'minor pentatonic is in minor, degrees 1, ♭3, 4, 5 and ♭7')
    .refine(({ degrees, start, length }) => degrees.includes('1') || (start === 'any' && length[0] > 5), 'degrees must include 1 (the start, or the end of a phrase ≤ 5 notes)'),
});
// One member per exercise kind.
const template = z.discriminatedUnion('kind', [degreeIdTemplate, compareTemplate, stepSizeTemplate, noteNameTemplate, chordIdTemplate, keySignatureTemplate, humTemplate, dictationTemplate, tonicNameTemplate, tapBeatTemplate, modeIdTemplate, triadQualityTemplate, progressionIdTemplate, modulationTemplate]);

export const contentSchema = z.object({
  courses: z.array(z.object({ id, title: z.string().min(1), summary: z.string(), lessons: z.array(id) })),
  lessons: z.array(z.object({ id, title: z.string().min(1), pages: z.array(page), exercises: z.array(id), skills: z.array(id) })),
  templates: z.array(template),
  skills: z.array(z.object({ id, title: z.string().min(1), mastery: z.enum(['ear', 'piano', 'theory']).default('ear') })),
}).superRefine((c, ctx) => {
  const ids = (xs: { id: string }[]) => new Set(xs.map((x) => x.id));
  const templates = ids(c.templates), skills = ids(c.skills), used = new Set<string>();
  c.lessons.forEach((l, i) => {
    l.exercises.forEach((t, j) => {
      used.add(t);
      if (!templates.has(t)) ctx.addIssue({ code: 'custom', path: ['lessons', i, 'exercises', j], message: `unknown template ${t}` });
    });
    l.skills.forEach((s, j) => {
      if (!skills.has(s)) ctx.addIssue({ code: 'custom', path: ['lessons', i, 'skills', j], message: `unknown skill ${s}` });
    });
  });
  c.templates.forEach((t, i) => {
    if (!used.has(t.id)) ctx.addIssue({ code: 'custom', path: ['templates', i, 'id'], message: `template ${t.id} is not used by any lesson` });
  });
});

export type Content = z.infer<typeof contentSchema>;
export type ContentInput = z.input<typeof contentSchema>;
export type Skill = Content['skills'][number];
export type ExerciseTemplate = Content['templates'][number];
export type LessonPage =
  | { type: 'text'; paragraphs: string[] }
  | { type: 'figure'; figure: 'circle-of-fifths' | 'keyboard' | 'major-scale' | 'minor-scale' | 'diatonic-chords'; lit?: number[] }
  | { type: 'anchor-picker' }
  | { type: 'tap-calibration' }
  | { type: 'song-lab'; task: 'find-home' | 'find-notes' | 'major-or-minor' | 'which-loop' | 'full-workflow' | 'check-analyser' }
  | { type: 'example'; label: string; play: 'cadence' | { cadence: true; mode?: Mode; natural?: true } | { degrees: Degree[]; keys?: number; voice?: 'bass'; anchor?: true; mode?: Mode; tonic?: number; natural?: true } | { phrase: Degree[]; keys?: number; mode?: Mode; tonic?: number; drone?: true; octaves?: number[]; natural?: true } | { chords: Roman[]; keys?: number } | { triad: { root: number; quality: Quality } } | { notes: number[]; chord?: number[] } | { groove: { bpm: number; bars: number; arrangement?: true } } | { arrangement: { progression: Roman[]; bpm: number; bars: number; style: 'pop' | 'ballad'; keys?: number; mode?: Mode; tonic?: number } } | { modulation: { move: ModulationMove; bpm: number; style: 'pop' | 'ballad' } } };
export type Lesson = Content['lessons'][number];
export type Course = Content['courses'][number];
