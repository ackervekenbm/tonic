// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { describe, expect, it } from 'vitest';
import { cadence, DEFAULT_ANCHOR_MIDI, fromAnchor, generate, KIND_REGISTRY, PC_NAMES, type TonicNameParams } from '../src';

const params: TonicNameParams = { timbres: ['piano', 'synth', 'organ', 'pluck'], register: [48, 76] };
const tonicName = (seed: number, p = params) => generate({ id: 'tonic-name-all', kind: 'tonic-name', params: p }, seed);
const anchorHum = (seed: number, anchorMidi?: number) => generate({ id: 'anchor-hum', kind: 'hum', params: { anchor: true, anchorMidi } }, seed);

describe('tonic-name', () => {
  it('a cadence, then home; the answer is home\'s pitch-class name, all 12 over 500 seeds', () => {
    const seen = new Set<string>();
    for (let seed = 0; seed < 500; seed++) {
      const q = tonicName(seed);
      expect(q.context).toEqual(cadence(q.key!, q.tonicMidi!));
      expect(q.prompt.map((e) => e.midi)).toEqual([q.tonicMidi]);
      expect(q.answer).toBe(PC_NAMES[q.tonicMidi! % 12]);
      expect(q.skillIds).toEqual(['anchor.tonic-name']);
      seen.add(q.answer);
    }
    expect([...seen].sort()).toEqual([...PC_NAMES].sort());
  });

  it('auto-graded; staged on piano it is the same question', () => {
    const q = tonicName(7);
    expect(KIND_REGISTRY['tonic-name'].grade(q, q.answer)).toBe(true);
    expect(KIND_REGISTRY['tonic-name'].grade(q, q.answer === 'C' ? 'D' : 'C')).toBe(false);
    expect(KIND_REGISTRY['tonic-name'].selfGraded).toBeUndefined();
    for (let seed = 0; seed < 50; seed++)
      expect({ ...tonicName(seed, { ...params, timbres: ['piano'] }), timbre: 0, params: 0 }).toEqual({ ...tonicName(seed), timbre: 0, params: 0 });
  });
});

describe('fromAnchor', () => {
  it('up to six half steps above, else below; any octave of the pitch class', () => {
    expect(fromAnchor(11, 69)).toBe(2);
    expect(fromAnchor(0, 40)).toBe(-4);
    expect(fromAnchor(48, 40)).toBe(-4);
    expect(fromAnchor(3, 69)).toBe(6);
    expect(fromAnchor(4, 69)).toBe(-5);
    expect(fromAnchor(9, 69)).toBe(0);
  });
});

describe('anchor hum', () => {
  it('no cadence and no key: the anchor itself, on piano, in anchor.recall', () => {
    const q = anchorHum(3);
    expect(q.context).toEqual([]);
    expect(q.key).toBeNull();
    expect(q.tonicMidi).toBeNull();
    expect(q.timbre).toBe('piano');
    expect(q.prompt.map((e) => e.midi)).toEqual([DEFAULT_ANCHOR_MIDI]);
    expect(q.answer).toBe('A');
    expect(q.skillIds).toEqual(['anchor.recall']);
    expect(KIND_REGISTRY.hum.skills({ anchor: true })).toEqual(['anchor.recall']);
  });

  it('the anchor in the params is the target', () => {
    const q = anchorHum(3, 40);
    expect(q.prompt.map((e) => e.midi)).toEqual([40]);
    expect(q.answer).toBe('E');
    expect(q.params).toEqual({ anchor: true, anchorMidi: 40 });
  });
});
