import type { AttemptRecord } from '@tonic/shared';
import { describe, expect, it } from 'vitest';
import { generate, KIND_REGISTRY, masteryOf, PC_NAMES, type CompareParams, type NoteNameParams, type StepSizeParams } from '../src';

const seeds = Array.from({ length: 200 }, (_, i) => i);

describe('compare', () => {
  const params: CompareParams = { intervals: [2, 7], register: [48, 72], timbres: ['piano', 'synth'] };
  const gen = (seed: number) => generate({ id: 'cmp', kind: 'compare', params }, seed);
  it('the answer is the direction of the second note, within the interval range and register', () => {
    for (const s of seeds) {
      const q = gen(s);
      const [a, b] = q.prompt.map((e) => e.midi) as [number, number];
      expect(q.answer).toBe(b > a ? 'higher' : 'lower');
      expect(Math.abs(b - a)).toBeGreaterThanOrEqual(2);
      expect(Math.abs(b - a)).toBeLessThanOrEqual(7);
      for (const m of [a, b]) expect(m >= 48 && m <= 72).toBe(true);
      expect(q.prompt[1]!.time - q.prompt[0]!.time).toBeCloseTo(0.9);
      expect(q.context).toEqual([]);
      expect(q.key!.tonic).toBe(a % 12);
      expect(q.skillIds).toEqual(['pitch.direction']);
    }
    expect(new Set(seeds.map((s) => gen(s).answer)).size).toBe(2);
  });
  it('grades', () => {
    const q = gen(1);
    expect(KIND_REGISTRY.compare.grade(q, q.answer)).toBe(true);
    expect(KIND_REGISTRY.compare.grade(q, q.answer === 'higher' ? 'lower' : 'higher')).toBe(false);
  });
});

describe('step-size', () => {
  const params: StepSizeParams = { register: [48, 72], timbres: ['piano'] };
  const gen = (seed: number) => generate({ id: 'step', kind: 'step-size', params }, seed);
  it('a half or whole step, matching the answer and its skill', () => {
    for (const s of seeds) {
      const q = gen(s);
      const d = Math.abs(q.prompt[1]!.midi - q.prompt[0]!.midi);
      expect(q.answer).toBe(d === 1 ? 'half' : d === 2 ? 'whole' : 'neither');
      expect(q.skillIds).toEqual([`step.${q.answer}`]);
      for (const e of q.prompt) expect(e.midi >= 48 && e.midi <= 72).toBe(true);
    }
    expect(new Set(seeds.map((s) => Math.sign(gen(s).prompt[1]!.midi - gen(s).prompt[0]!.midi))).size).toBe(2);
  });
  it('a wrong answer also counts against the chosen step', () => {
    const q = gen(3);
    const wrong = q.answer === 'half' ? 'whole' : 'half';
    const a = { skillIds: q.skillIds, params: { ...q.params }, answer: wrong, correct: false, key: 'C:major', timbre: 'piano', clientTs: '2026-01-01T00:00:00Z', id: 'x' } as unknown as AttemptRecord;
    expect(masteryOf([a], `step.${wrong}`).trials).toBe(1);
    expect(masteryOf([{ ...a, correct: true, answer: q.answer }], `step.${wrong}`).trials).toBe(0);
  });
});

describe('note-name', () => {
  const gen = (params: NoteNameParams, seed: number) => generate({ id: 'nn', kind: 'note-name', params }, seed);
  it('naturals never mark a black key; four distinct choices with the answer', () => {
    for (const set of ['naturals', 'accidentals'] as const)
      for (const s of seeds) {
        const q = gen({ set, range: [48, 71] }, s);
        if (q.kind !== 'note-name') throw new Error('kind');
        expect(PC_NAMES[q.midi % 12]).toBe(q.answer);
        expect(q.answer.includes('/')).toBe(set === 'accidentals');
        expect(new Set(q.choices).size).toBe(4);
        expect(q.choices).toContain(q.answer);
        for (const c of q.choices) expect(c.includes('/')).toBe(set === 'accidentals');
        expect(q.midi >= 48 && q.midi <= 71).toBe(true);
        expect(q).toMatchObject({ key: null, timbre: null, tonicMidi: null, prompt: [], context: [], skillIds: [`notes.${set}`] });
      }
  });
});

describe('skills()', () => {
  it('lists what each kind can ask', () => {
    expect(KIND_REGISTRY['degree-id'].skills({ degrees: ['1', '5'] })).toEqual(['degree.1.major', 'degree.5.major']);
    expect(KIND_REGISTRY['step-size'].skills({})).toEqual(['step.half', 'step.whole']);
    expect(KIND_REGISTRY['note-name'].skills({ set: 'accidentals' })).toEqual(['notes.accidentals']);
  });
});
