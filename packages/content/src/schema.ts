import { z } from 'zod';
import type { Degree, DegreeIdParams } from '@tonic/engine';

const id = z.string().regex(/^[a-z0-9]+(?:[-.][a-z0-9]+)*$/);

const degree = z.enum(['1', '2', '3', '4', '5', '6', '7']);
const paramsSchema = z.object({
  mode: z.literal('major'),
  degrees: z.array(degree).min(1),
  // Piano is where every skill starts (timbre staging), so each template offers it.
  timbres: z.array(z.enum(['piano', 'synth', 'organ', 'pluck'])).refine((ts) => ts.includes('piano'), 'timbres must include piano'),
  register: z.tuple([z.number().int(), z.number().int()]).refine(([lo, hi]) => hi - lo >= 12, 'register must span at least an octave'),
});

const page = z.discriminatedUnion('type', [
  z.object({ type: z.literal('text'), paragraphs: z.array(z.string().min(1)).min(1) }),
  z.object({
    type: z.literal('example'),
    label: z.string().min(1),
    play: z.union([z.literal('cadence'), z.object({ degrees: z.array(degree).min(1), keys: z.number().int().min(1).max(4).optional() })]),
  }),
  z.object({ type: z.literal('figure'), figure: z.enum(['circle-of-fifths', 'keyboard', 'major-scale']) }),
]);

const degreeIdTemplate = z.object({ id, kind: z.literal('degree-id'), params: paramsSchema, questionCount: z.number().int().positive() });
// Later slices append one member per exercise kind.
const template = z.discriminatedUnion('kind', [degreeIdTemplate]);

export const contentSchema = z.object({
  courses: z.array(z.object({ id, title: z.string().min(1), summary: z.string(), lessons: z.array(id) })),
  lessons: z.array(z.object({ id, title: z.string().min(1), pages: z.array(page), exercises: z.array(id), skills: z.array(id) })),
  templates: z.array(template),
  skills: z.array(z.object({ id, title: z.string().min(1), mastery: z.enum(['ear', 'theory']).default('ear') })),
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
export type ExerciseTemplate = Omit<z.infer<typeof degreeIdTemplate>, 'params'> & { params: DegreeIdParams };
export type LessonPage =
  | { type: 'text'; paragraphs: string[] }
  | { type: 'figure'; figure: 'circle-of-fifths' | 'keyboard' | 'major-scale' }
  | { type: 'example'; label: string; play: 'cadence' | { degrees: Degree[]; keys?: number } };
export type Lesson = Content['lessons'][number];
export type Course = Content['courses'][number];
