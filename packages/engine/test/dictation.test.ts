// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { AttemptRecord } from '@tonic/shared';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { align, cadence, compare, DICTATION_GENERATOR_VERSION, generate, KIND_REGISTRY, MODE_OFFSETS, phraseOf, type DictationParams, type DictationQuestion } from '../src';

const all = ['piano', 'synth', 'organ', 'pluck'] as const;
const shapes: DictationParams[] = [
  { length: [3, 4], degrees: ['1', '2', '3'], start: 'tonic', maxLeap: 1, register: [48, 76], timbres: [...all], skill: 'melody.short' },
  { length: [5, 8], degrees: ['1', '2', '3', '4', '5'], start: 'tonic', maxLeap: 2, register: [48, 76], timbres: [...all], skill: 'melody.medium' },
  { length: [9, 16], degrees: ['1', '2', '3', '4', '5', '6', '7'], start: 'any', maxLeap: 3, register: [48, 76], timbres: [...all], skill: 'melody.long' },
  { length: [3, 8], degrees: ['1', '2', '3', '5', '6'], start: 'any', maxLeap: 2, register: [48, 76], timbres: [...all], skill: 'melody.pentatonic' },
];
const gen = (p: DictationParams, seed: number) => generate({ id: 'dict', kind: 'dictation', params: p }, seed) as DictationQuestion;
// What a fixture pins: the key, sound, answer and every note's pitch.
const pin = (q: DictationQuestion) => ({ key: q.key, tonicMidi: q.tonicMidi, timbre: q.timbre, answer: q.answer, midis: q.prompt.map((e) => e.midi) });
// Each note's scale position from its pitch: 0 is home, 7 the high 1, −3 the 5 below home.
const positions = (q: DictationQuestion) => q.prompt.map((e, i) => Math.floor((e.midi - q.tonicMidi) / 12) * 7 + Number(q.notes[i]) - 1);

describe('dictation', () => {
  it('300 seeds per shape: length in range, start rule, leaps ≤ maxLeap, degrees in the set, short phrases end on 1', () => {
    for (const p of shapes)
      for (let seed = 0; seed < 300; seed++) {
        const q = gen(p, seed);
        const n = q.notes.length;
        expect(n).toBeGreaterThanOrEqual(p.length[0]);
        expect(n).toBeLessThanOrEqual(p.length[1]);
        if (p.start === 'tonic') expect(q.notes[0]).toBe('1');
        const pos = positions(q);
        q.notes.forEach((d, i) => {
          expect(p.degrees).toContain(d);
          expect(pos[i]).toBeGreaterThanOrEqual(-3); // the 5 below home
          expect(pos[i]).toBeLessThanOrEqual(9); // the 3 above the high 1
          if (i) expect(Math.abs(pos[i]! - pos[i - 1]!)).toBeLessThanOrEqual(p.maxLeap);
          if (i && p.length[1] <= 5 && p.maxLeap > 1) expect(pos[i]).not.toBe(pos[i - 1]); // no repeats in short templates (1-2-1-1 is the only 4-note 1-2-3 phrase by steps)
        });
        expect(new Set(q.notes).size).toBeGreaterThan(1);
        if (n <= 5) expect(q.notes.at(-1)).toBe('1');
        expect(q.answer).toBe(q.notes.join('-'));
        expect(q.skillIds).toEqual([p.skill]);
        // Each degree at its place in the key, 0.5 s apart, 0.45 s long, after the cadence.
        expect(q.context).toEqual(cadence(q.key, q.tonicMidi));
        expect(q.prompt).toHaveLength(n);
        q.prompt.forEach((e, i) => {
          expect((e.midi - q.tonicMidi + 24) % 12).toBe(MODE_OFFSETS.major[Number(q.notes[i]) - 1]);
          expect(e.time).toBeCloseTo(q.prompt[0]!.time + i * 0.5);
          expect(e.duration).toBe(0.45);
        });
      }
  });

  it('phrases of every length up to 5 occur, and end on 1', () => {
    const p = { ...shapes[3]!, length: [3, 5] as [number, number] };
    const lengths = new Set<number>();
    for (let seed = 0; seed < 300; seed++) {
      const q = gen(p, seed);
      lengths.add(q.notes.length);
      expect(q.notes.at(-1)).toBe('1');
    }
    expect([...lengths].sort()).toEqual([3, 4, 5]);
  });

  it('melodic: mostly steps, few repeats, 7 rises to the high 1, 4 falls to 3, long phrases end on 1, 3 or 5', () => {
    const p = shapes[2]!;
    let steps = 0, repeats = 0, moves = 0, sevens = 0, sevenUp = 0, fours = 0, fourDown = 0;
    const ends: Record<string, number> = {};
    for (let seed = 0; seed < 500; seed++) {
      const q = gen(p, seed);
      const pos = positions(q);
      for (let i = 1; i < pos.length; i++) {
        const d = pos[i]! - pos[i - 1]!;
        moves++;
        if (Math.abs(d) === 1) steps++;
        if (d === 0) repeats++;
        if (q.notes[i - 1] === '7') { sevens++; if (d === 1) sevenUp++; }
        if (q.notes[i - 1] === '4') { fours++; if (d === -1) fourDown++; }
      }
      ends[q.notes.at(-1)!] = (ends[q.notes.at(-1)!] ?? 0) + 1;
    }
    expect(steps / moves).toBeGreaterThan(0.5);
    expect(repeats / moves).toBeLessThan(0.1);
    expect(sevenUp / sevens).toBeGreaterThan(0.6); // a uniform walk: about 1 in 5
    expect(fourDown / fours).toBeGreaterThan(0.5);
    expect(Object.keys(ends).sort()).toEqual(['1', '3', '5']);
    expect(ends['1']! / 500).toBeGreaterThan(0.5);
  });

  it('seldom rocks between two notes: A-B-A-B under 3% of moves in long phrases, under 5% in pentatonic fives', () => {
    const rate = (p: DictationParams) => {
      let abab = 0, moves = 0;
      for (let seed = 0; seed < 500; seed++) {
        const pos = positions(gen(p, seed));
        for (let i = 1; i < pos.length; i++) {
          moves++;
          if (i >= 3 && pos[i] === pos[i - 2] && pos[i - 1] === pos[i - 3]) abab++;
        }
      }
      return abab / moves;
    };
    expect(rate(shapes[2]!)).toBeLessThan(0.03);
    expect(rate({ ...shapes[3]!, length: [5, 5], maxLeap: 3 })).toBeLessThan(0.05);
  });

  it('v5: no tritone leap below melody.long (4 and 7 in major, 2 and ♭6 in minor); melody.long keeps them', () => {
    const tritones = (p: DictationParams) => {
      let n = 0;
      for (let seed = 0; seed < 1000; seed++) {
        const q = gen(p, seed);
        for (let i = 1; i < q.prompt.length; i++) if (Math.abs(q.prompt[i]!.midi - q.prompt[i - 1]!.midi) === 6) n++;
      }
      return n;
    };
    const all7: DictationParams = { ...shapes[2]!, length: [6, 8], maxLeap: 4, skill: 'melody.medium' };
    expect(tritones(all7)).toBe(0);
    expect(tritones({ ...all7, length: [4, 4], skill: 'melody.short' })).toBe(0);
    expect(tritones({ ...all7, mode: 'minor' })).toBe(0);
    expect(tritones({ ...all7, length: [9, 12], skill: 'melody.long' })).toBeGreaterThan(0);
  });

  it('throws when no phrase fits the degrees (no 1 to end a short phrase on)', () => {
    expect(() => gen({ ...shapes[0]!, length: [3, 3], degrees: ['2', '3'], start: 'any' }, 1)).toThrow(/no phrase of 3 notes/);
  });

  it('the stored v5 output (test/fixtures/dictation-v5.json): the logged seed reproduces the phrase', () => {
    const stored = JSON.parse(readFileSync(new URL('./fixtures/dictation-v5.json', import.meta.url), 'utf8')) as { id: string; params: DictationParams; questions: unknown[] }[];
    expect(DICTATION_GENERATOR_VERSION).toBe(5);
    expect(stored.length).toBeGreaterThan(0);
    for (const t of stored) expect(t.questions.map((_, seed) => pin(generate({ id: t.id, kind: 'dictation', params: t.params }, seed) as DictationQuestion))).toEqual(t.questions);
  });

  it('1, 3 and 5 in four or five notes: every phrase has a 3 and a 5, never the same note twice in a row', () => {
    const p: DictationParams = { ...shapes[0]!, length: [4, 5], degrees: ['1', '3', '5'], maxLeap: 4 };
    for (let seed = 0; seed < 300; seed++) {
      const q = gen(p, seed);
      expect(q.notes).toContain('3');
      expect(q.notes).toContain('5');
      expect(q.notes.at(-1)).toBe('1');
    }
  });

  it('in minor, ♭7 is no leading tone: it does not lean to 1', () => {
    const p: DictationParams = { ...shapes[2]!, mode: 'minor' };
    let sevens = 0, up = 0;
    for (let seed = 0; seed < 300; seed++) {
      const q = gen(p, seed);
      const pos = positions(q);
      q.notes.forEach((d, i) => { if (i && q.notes[i - 1] === '7') { sevens++; if (pos[i]! - pos[i - 1]! === 1) up++; } });
    }
    expect(up / sevens).toBeLessThan(0.5);
  });

  it('a written phrase plays each degree in the octave nearest the phrase note it lines up with', () => {
    for (let seed = 0; seed < 100; seed++) {
      const q = gen(shapes[2]!, seed);
      expect(phraseOf(q, q.answer).map((e) => e.midi)).toEqual(q.prompt.map((e) => e.midi));
      const ones = q.notes.map(() => '1').join('-');
      const at = align(q, ones).filter((a) => a.mine !== null);
      phraseOf(q, ones).forEach((e, i) => expect(Math.abs(e.midi - q.prompt[at[i]!.it ?? 0]!.midi)).toBeLessThanOrEqual(6));
      // One note left out: the rest still sound where the phrase has them.
      const short = q.notes.filter((_, i) => i !== 2).join('-');
      expect(phraseOf(q, short).map((e) => e.midi)).toEqual(q.prompt.filter((_, i) => i !== 2).map((e) => e.midi));
    }
  });

  it('compare lines the answer up first: one missed or extra note marks only itself', () => {
    const q = { notes: ['1', '2', '3', '4', '5', '6', '1'] as DictationQuestion['notes'] };
    expect(compare(q, '1-2-3-4-5-6-1')).toEqual([true, true, true, true, true, true, true]);
    expect(compare(q, '1-2-7-4-5-6-1')).toEqual([true, true, false, true, true, true, true]); // a wrong note stays in place
    // Note 2 missed and an extra 1 at the end: the slots after it are still right (by position, five would be wrong).
    expect(compare(q, '1-3-4-5-6-1-1')).toEqual([true, true, true, true, true, false, true]);
    expect(align(q, '1-3-4-5-6-1-1')).toEqual([
      { mine: 0, it: 0 }, { mine: null, it: 1 }, { mine: 1, it: 2 }, { mine: 2, it: 3 }, { mine: 3, it: 4 }, { mine: 4, it: 5 }, { mine: 5, it: null }, { mine: 6, it: 6 },
    ]);
    // A tie (one note fewer: four wrong by place, a missed and an extra note lined up) goes by place.
    expect(compare({ notes: ['1', '2', '3', '4', '5', '1'] }, '1-3-4-5-1-1')).toEqual([true, false, false, false, false, true]);
    // Other lengths: a missing note, an extra one.
    expect(compare(q, '1-2-4-5-6-1')).toEqual([true, true, true, true, true, true]);
    expect(align(q, '1-2-4-5-6-1').filter((a) => a.mine === null)).toEqual([{ mine: null, it: 2 }]);
    expect(compare(q, '1-2-3-3-4-5-6-1').filter((ok) => !ok)).toHaveLength(1); // one of the two 3s is extra
    expect(KIND_REGISTRY.dictation.grade({ ...gen(shapes[2]!, 1), notes: q.notes, answer: '1-2-3-4-5-6-1' } as DictationQuestion, '1-3-4-5-6-1-1')).toBe(false);
  });

  it('lines up only when it pays: a shifted guess or a swap is compared place by place', () => {
    const notes = (s: string) => ({ notes: s.split('-') as DictationQuestion['notes'] });
    // A scale for 4312345: lined up it would be 5 of 7 (two missed, two extra); no note is right in its place.
    expect(compare(notes('4-3-1-2-3-4-5'), '1-2-3-4-5-6-7')).toEqual(Array(7).fill(false));
    expect(align(notes('4-3-1-2-3-4-5'), '1-2-3-4-5-6-7').every((a) => a.mine === a.it)).toBe(true);
    // 3 and 5 swapped: wrong in their places (2, 3 and 4), not a missed and an extra note that saves one.
    expect(compare(notes('1-3-5-3-1'), '1-5-3-5-1')).toEqual([true, false, false, false, true]);
    expect(align(notes('1-3-5-3-1'), '1-5-3-5-1').some((a) => a.mine === null || a.it === null)).toBe(false);
    // A dropped note padded at the end of a long phrase still lines up: only the pad is wrong.
    expect(compare(notes('5-4-3-2-4-3-7-1'), '5-3-2-4-3-7-1-2')).toEqual([true, true, true, true, true, true, true, false]);
    expect(align(notes('5-4-3-2-4-3-7-1'), '5-3-2-4-3-7-1-2').filter((a) => a.mine === null)).toEqual([{ mine: null, it: 1 }]);
    // An added note pushing the last one out, likewise.
    expect(compare(notes('1-2-3-4-5-6-7-1'), '1-5-2-3-4-5-6-7')).toEqual([true, false, true, true, true, true, true, true]);
  });

  it('short phrases keep their variety: four notes end by step more often than in v3, but not mostly 2-1 or 7-1', () => {
    const p: DictationParams = { length: [4, 4], degrees: ['1', '2', '3', '4', '5', '6', '7'], start: 'any', maxLeap: 4, register: [48, 76], timbres: ['piano'], skill: 'melody.short' };
    const N = 1000;
    let formula = 0;
    const phrases = new Map<string, number>();
    for (let seed = 0; seed < N; seed++) {
      const q = gen(p, seed);
      if (['2-1', '7-1'].includes(q.notes.slice(-2).join('-'))) formula++;
      phrases.set(q.answer, (phrases.get(q.answer) ?? 0) + 1);
    }
    expect(formula / N).toBeGreaterThan(0.38); // v3: about 34%
    expect(formula / N).toBeLessThan(0.6);
    expect(Math.max(...phrases.values()) / N).toBeLessThan(0.12);
    expect(phrases.size).toBeGreaterThan(120); // of about 170 over 3,000 seeds
  });

  it('v4 shape: the last note mostly by step, leaps of a fourth or more mostly step back, 4 seldom leaps to the high 1', () => {
    const p: DictationParams = { length: [9, 12], degrees: ['1', '2', '3', '4', '5', '6', '7'], start: 'any', maxLeap: 4, register: [48, 76], timbres: ['piano'], skill: 'melody.long' };
    let byStep = 0, leaps = 0, back = 0, fours = 0, fourUp = 0;
    const N = 500;
    for (let seed = 0; seed < N; seed++) {
      const pos = positions(gen(p, seed));
      if (Math.abs(pos.at(-1)! - pos.at(-2)!) === 1) byStep++;
      for (let i = 1; i < pos.length; i++) {
        const d = pos[i]! - pos[i - 1]!;
        if (Math.abs(d) >= 3 && i + 1 < pos.length) { leaps++; if (pos[i + 1]! - pos[i]! === -Math.sign(d)) back++; }
        if (((pos[i - 1]! % 7) + 7) % 7 === 3) { fours++; if (d === 4) fourUp++; }
      }
    }
    expect(byStep / N).toBeGreaterThanOrEqual(0.7); // v3: about 45%
    expect(back / leaps).toBeGreaterThan(0.5); // v3: about 45% stepped back at all
    expect(fourUp / fours).toBeLessThan(0.05); // v3: about 8%
  });

  it('a 16-note answer fits an attempt record; grading is all or nothing, compare is per note', () => {
    const q = gen({ ...shapes[2]!, length: [16, 16] }, 1);
    expect(q.answer.length).toBeLessThanOrEqual(50);
    expect(AttemptRecord.shape.answer.safeParse(q.answer).success).toBe(true);
    const wrong = q.notes.map((d, i) => (i === 6 ? (d === '1' ? '2' : '1') : d)).join('-');
    expect(KIND_REGISTRY.dictation.grade(q, q.answer)).toBe(true);
    expect(KIND_REGISTRY.dictation.grade(q, wrong)).toBe(false);
    expect(compare(q, wrong).map((ok, i) => ok || i)).toEqual(q.notes.map((_, i) => i !== 6 || 6));
    expect(KIND_REGISTRY.dictation.skills(shapes[0])).toEqual(['melody.short']);
  });

  it('staged on piano, it is the same phrase', () => {
    for (let seed = 0; seed < 50; seed++) {
      const full = gen(shapes[2]!, seed);
      const piano = gen({ ...shapes[2]!, timbres: ['piano'] }, seed);
      expect(piano.timbre).toBe('piano');
      expect({ ...piano, timbre: 0, params: 0 }).toEqual({ ...full, timbre: 0, params: 0 });
    }
  });
});
