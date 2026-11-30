// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { describe, expect, it } from 'vitest';
import { generate, KIND_REGISTRY, modeMaterial, MODE_OFFSETS, type Mode, type ModeIdParams, type ModeIdQuestion } from '../src';

const seeds = Array.from({ length: 300 }, (_, i) => i);
const gen = (params: ModeIdParams, seed: number) => generate({ id: 'modes', kind: 'mode-id', params }, seed) as ModeIdQuestion;
const majorMinor: ModeIdParams = { modes: ['minor', 'major'], material: 'cadence', register: [48, 76], timbres: ['piano', 'synth', 'organ', 'pluck'] };
const phrase = (modes: Mode[]): ModeIdParams => ({ ...majorMinor, modes, material: 'phrase' });
const pcOf = (q: ModeIdQuestion, midi: number) => (((midi - q.tonicMidi) % 12) + 12) % 12;

describe('mode-id', () => {
  it('over 300 seeds both modes appear, each in many keys, and the answer is the key\'s mode', () => {
    const qs = seeds.map((s) => gen(majorMinor, s));
    for (const m of ['major', 'minor'] as const) expect(new Set(qs.filter((q) => q.answer === m).map((q) => q.key.tonic)).size).toBeGreaterThan(6);
    qs.forEach((q) => expect(q.key.mode).toBe(q.answer));
    expect(qs[0]!.choices).toEqual(['major', 'minor']);
  });

  it('is deterministic from the seed', () => expect(gen(phrase(['major', 'minor']), 9)).toEqual(gen(phrase(['major', 'minor']), 9)));

  it('cadence material: the cadence, then the tonic triad held, with the ♭3 in minor', () => {
    for (const s of seeds.slice(0, 50)) {
      const q = gen(majorMinor, s);
      const last = q.prompt.slice(-4);
      expect(last.every((e) => e.duration === 1.2 && e.time === last[0]!.time)).toBe(true);
      expect(last.map((e) => pcOf(q, e.midi)).sort((a, b) => a - b)).toEqual(q.answer === 'minor' ? [0, 0, 3, 7] : [0, 0, 4, 7]);
      expect(q.context).toEqual([]);
    }
  });

  it('phrase material: 5–8 notes from 1 to 1 by steps of at most two scale steps, holding 3 (and 7, 6 for Mixolydian, Dorian), over a low drone on 1', () => {
    for (const modes of [['major', 'minor'], ['major', 'mixolydian'], ['minor', 'dorian'], ['major', 'minor', 'mixolydian', 'dorian']] as Mode[][])
      for (const s of seeds) {
        const q = gen(phrase(modes), s);
        const [drone, ...tune] = q.prompt;
        const pcs = tune.map((e) => pcOf(q, e.midi));
        expect(q.phrase).toHaveLength(tune.length);
        expect(tune.length).toBeGreaterThanOrEqual(5);
        expect(tune.length).toBeLessThanOrEqual(8);
        expect([tune[0]!.midi, tune.at(-1)!.midi]).toEqual([q.tonicMidi, q.tonicMidi]);
        tune.slice(1).forEach((e, i) => expect(Math.abs(e.midi - tune[i]!.midi)).toBeLessThanOrEqual(5));
        tune.forEach((e) => expect(e.midi).toBeGreaterThanOrEqual(q.tonicMidi - 4));
        const has = (d: number) => pcs.includes(MODE_OFFSETS[q.answer][d - 1]!);
        expect(pcs.every((pc) => MODE_OFFSETS[q.answer].includes(pc))).toBe(true);
        expect(has(3)).toBe(true);
        if (modes.includes('mixolydian')) expect(has(7)).toBe(true);
        if (modes.includes('dorian')) expect(has(6)).toBe(true);
        expect(drone!.midi).toBe(q.tonicMidi - 12);
        expect(drone!.time).toBe(0);
        expect(drone!.time + drone!.duration).toBeGreaterThanOrEqual(tune.at(-1)!.time + tune.at(-1)!.duration);
        expect(tune.map((e, i) => e.time - (tune[i - 1]?.time ?? e.time - 0.5))).toEqual(tune.map(() => 0.5));
      }
  });

  it('modeMaterial re-voices the same tune in another mode', () => {
    const q = gen(phrase(['major', 'minor']), 3);
    const other = modeMaterial(q, q.answer === 'major' ? 'minor' : 'major');
    expect(other.map((e) => e.time)).toEqual(q.prompt.map((e) => e.time));
    expect(other.some((e, i) => e.midi !== q.prompt[i]!.midi)).toBe(true);
  });

  it('arrangement material: a 4-bar loop in the mode (I–IV–V–I, Mixolydian I–♭VII–IV–I, Dorian i–IV–i–IV), its chords and melody on the question\'s timbre, re-voiced for feedback', () => {
    const params: ModeIdParams = { ...majorMinor, modes: ['major', 'minor', 'mixolydian', 'dorian'], material: 'arrangement' };
    const bar = 4 * (60 / 90);
    const third = { major: 4, minor: 3, mixolydian: 4, dorian: 3 } as const;
    for (const s of seeds.slice(0, 40)) {
      const q = gen({ ...params, register: [48, 60] }, s);
      expect(q.tonicMidi).toBeGreaterThanOrEqual(52); // the band's home range, whatever the template's register
      expect(q.tonicMidi).toBeLessThanOrEqual(75);
      const end = Math.max(...q.prompt.map((e) => e.time + e.duration));
      expect(end).toBeGreaterThan(3 * bar);
      expect(end).toBeLessThanOrEqual(4 * bar + 1e-9);
      expect(q.prompt.at(-1)!.time).toBe(Math.max(...q.prompt.map((e) => e.time))); // the answers open at the last onset
      const home = q.prompt.filter((e) => e.part === 'chords' && e.time === 0).map((e) => pcOf(q, e.midi)).sort((a, b) => a - b);
      expect(home).toEqual([0, third[q.answer], 7]);
      const roots = { major: [0, 5, 7, 0], minor: [0, 5, 7, 0], mixolydian: [0, 10, 5, 0], dorian: [0, 5, 0, 5] }[q.answer];
      expect(q.prompt.filter((e) => e.part === 'bass').map((e) => pcOf(q, e.midi))).toEqual(roots.flatMap((r) => [r, r]));
      const melody = q.prompt.filter((e) => e.part === 'melody').map((e) => pcOf(q, e.midi));
      expect(melody).toContain(MODE_OFFSETS[q.answer][5]); // its 6
      expect(melody).toContain(MODE_OFFSETS[q.answer][6]); // its 7
      expect(q.prompt.filter((e) => e.part === 'chords' || e.part === 'melody').every((e) => e.timbre === q.timbre)).toBe(true);
      const other = modeMaterial(q, q.answer === 'major' ? 'minor' : 'major');
      expect(other.map((e) => e.time)).toEqual(q.prompt.map((e) => e.time));
      expect(other.some((e, i) => e.midi !== q.prompt[i]!.midi)).toBe(true);
    }
  });

  it('skills: one per taught pair (major-minor, mixolydian, dorian), else mode.modal; graded by the mode', () => {
    expect(KIND_REGISTRY['mode-id'].skills(majorMinor)).toEqual(['mode.major-minor']);
    expect(KIND_REGISTRY['mode-id'].skills({ ...majorMinor, modes: ['mixolydian', 'major'] })).toEqual(['mode.mixolydian']);
    expect(KIND_REGISTRY['mode-id'].skills({ ...majorMinor, modes: ['minor', 'dorian'] })).toEqual(['mode.dorian']);
    expect(KIND_REGISTRY['mode-id'].skills({ ...majorMinor, modes: ['major', 'dorian'] })).toEqual(['mode.modal']);
    expect(KIND_REGISTRY['mode-id'].skills({ ...majorMinor, modes: ['major', 'minor', 'mixolydian', 'dorian'] })).toEqual(['mode.modal']);
    expect(KIND_REGISTRY['mode-id'].skills({ ...majorMinor, modes: ['major', 'minor', 'dorian'] })).toEqual(['mode.modal']);
    const q = gen(majorMinor, 1);
    expect(q.skillIds).toEqual(['mode.major-minor']);
    expect(KIND_REGISTRY['mode-id'].grade(q, q.answer)).toBe(true);
    expect(KIND_REGISTRY['mode-id'].grade(q, q.answer === 'major' ? 'minor' : 'major')).toBe(false);
  });

  it('staging: a piano-only question differs only in timbre', () => {
    for (const p of [majorMinor, phrase(['major', 'minor', 'dorian'])])
      for (const s of seeds.slice(0, 50)) {
        const full = gen(p, s), piano = gen({ ...p, timbres: ['piano'] }, s);
        expect({ ...piano, timbre: full.timbre, params: full.params }).toEqual(full);
      }
  });
});
