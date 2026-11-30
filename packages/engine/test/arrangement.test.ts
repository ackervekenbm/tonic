// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { describe, expect, it } from 'vitest';
import { arrangement, BASS_SPAN, loopBassHome, type ArrangementOptions } from '../src/arrangement';
import { generate, KEYS, MODULATION_MOVES, MODE_LOOPS, type ModulationQuestion, PROGRESSIONS, tonicMidiInRange, type Key, type Roman } from '../src';

const C = { tonic: 0, mode: 'major' } as const;
const base: ArrangementOptions = { key: C, progression: ['I', 'IV', 'V', 'I'], bpm: 120, bars: 4, style: 'pop', seed: 7, tonicMidi: 60 };
const at = (beat: number) => beat * 0.5; // seconds at 120 bpm

describe('arrangement', () => {
  it('is deterministic for a seed, sorted by time, and nothing sounds past the last bar', () => {
    for (const style of ['pop', 'ballad'] as const) {
      const a = arrangement({ ...base, style, melody: ['1', '3', '5', '3', '4', '6', '4', '6', '5', '2', '5', '2', '3', '2', '7', '1', '1'] });
      expect(arrangement({ ...base, style, melody: ['1', '3', '5', '3', '4', '6', '4', '6', '5', '2', '5', '2', '3', '2', '7', '1', '1'] })).toEqual(a);
      expect(a.map((e) => e.time)).toEqual(a.map((e) => e.time).sort((x, y) => x - y));
      for (const e of a) expect(e.time + e.duration).toBeLessThanOrEqual(at(16) + 1e-9);
      expect(a.filter((e) => e.part === 'melody')).toHaveLength(16); // one a beat, cut at the last bar
    }
    const seeds = new Set([1, 2, 3, 4, 5].map((seed) => JSON.stringify(arrangement({ ...base, seed }))));
    expect(seeds.size).toBeGreaterThan(1); // the seed varies the hats
  });

  it('the bass plays roots around home\'s bass: on 1 and the "and" of 2 (pop), on 1 (ballad)', () => {
    const bass = arrangement(base).filter((e) => e.part === 'bass');
    expect(bass.map((e) => e.midi)).toEqual([48, 48, 41, 41, 43, 43, 48, 48]); // C3, F and G below
    expect(bass.slice(0, 2).map((e) => e.time)).toEqual([0, at(1.5)]);
    expect(bass.every((e) => e.timbre === 'piano')).toBe(true);
    const ballad = arrangement({ ...base, style: 'ballad', key: { tonic: 9, mode: 'minor' }, tonicMidi: 57 }).filter((e) => e.part === 'bass');
    expect(ballad.map((e) => [e.midi, e.time])).toEqual([[45, 0], [38, at(4)], [40, at(8)], [45, at(12)]]); // A2, D and E below
  });

  it('chords in close voicing around home, from triad(): minor iv and a major V', () => {
    const notes = (bar: number) => arrangement({ ...base, key: { tonic: 9, mode: 'minor' }, tonicMidi: 57, style: 'ballad' })
      .filter((e) => e.part === 'chords' && e.time === at(4 * bar)).map((e) => e.midi).sort((a, b) => a - b);
    expect(notes(0)).toEqual([57, 60, 64]); // A C E
    expect(notes(1)).toEqual([53, 57, 62]); // D F A, folded: F A D
    expect(notes(2)).toEqual([56, 59, 64]); // E G# B
    const pop = arrangement(base).filter((e) => e.part === 'chords');
    expect(pop).toHaveLength(4 * 4 * 3); // every beat
    // The ballad strikes it on 1 and 3, so a piano or pluck chord doesn't fade under the drums.
    expect([...new Set(arrangement({ ...base, style: 'ballad' }).filter((e) => e.part === 'chords').map((e) => e.time / 0.5 % 4))]).toEqual([0, 2]);
    expect(pop.every((e) => e.timbre === 'piano')).toBe(true);
  });

  it('drums: pop kick 1 and 3, snare 2 and 4, 8th hats; ballad kick 1, snare 3, quarter hats', () => {
    const one = (style: 'pop' | 'ballad', voice: string) => arrangement({ ...base, style, bars: 1 }).filter((e) => e.voice === voice).map((e) => e.time / 0.5);
    expect(one('pop', 'kick')).toEqual([0, 2]);
    expect(one('pop', 'snare')).toEqual([1, 3]);
    expect(one('pop', 'hat')).toEqual([0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5]);
    expect(one('ballad', 'kick')).toEqual([0]);
    expect(one('ballad', 'snare')).toEqual([2]);
    expect(one('ballad', 'hat')).toEqual([0, 1, 2, 3]);
  });

  it('a progression longer than bars is cut; shorter repeats; part timbres can be chosen', () => {
    const roots = (o: Partial<ArrangementOptions>) => arrangement({ ...base, style: 'ballad', ...o }).filter((e) => e.part === 'bass').map((e) => e.midi);
    expect(roots({ bars: 2 })).toEqual([48, 41]);
    expect(roots({ progression: ['I', 'V'], bars: 3 })).toEqual([48, 43, 48]);
    expect(arrangement({ ...base, timbres: { bass: 'organ' } }).find((e) => e.part === 'bass')!.timbre).toBe('organ');
  });

  // The roots a loop's bass plays, one a bar, in a key with home at its usual exercise height.
  const roots = (key: Key, progression: Roman[]) =>
    arrangement({ ...base, key, progression, bars: progression.length, style: 'ballad', tonicMidi: tonicMidiInRange(key, 52, 75) }).filter((e) => e.part === 'bass').map((e) => e.midi);
  const loops = [...Object.values(PROGRESSIONS).flatMap((set) => Object.values(set)), ...Object.values(MODE_LOOPS), ['bVI', 'bVII', 'i', 'i'] as Roman[]];

  it('home\'s bass in 40–51 for homes in 52–75, every root −7…+4 half steps from it, IV–V a step up: ♭VI–♭VII–i climbs to home in all 12 keys', () => {
    for (const mode of ['major', 'minor'] as const)
      for (const key of KEYS[mode]) {
        const home = loopBassHome(tonicMidiInRange(key, 52, 75));
        expect(home).toBeGreaterThanOrEqual(40);
        expect(home).toBeLessThanOrEqual(51);
        const climb = roots(key, mode === 'minor' ? ['bVI', 'bVII', 'i'] : ['I', 'bVI', 'bVII', 'I']);
        expect(climb.slice(-3)).toEqual([home - 4, home - 2, home]);
        expect(roots(key, ['I', 'V', 'vi', 'IV', 'ii'])).toEqual([home, home - 5, home - 3, home - 7, home + 2]);
        expect(roots(key, ['IV', 'V'])).toEqual([home - 7, home - 5]);
        for (const loop of loops)
          for (const r of roots(key, loop)) {
            expect(r - home).toBeGreaterThanOrEqual(BASS_SPAN[0]);
            expect(r - home).toBeLessThanOrEqual(BASS_SPAN[1]);
          }
      }
  });

  it('no loop\'s bass leaps more than a sixth (9 half steps)', () => {
    for (const key of [...KEYS.major, ...KEYS.minor])
      for (const loop of loops) {
        const rs = roots(key, loop);
        for (let i = 1; i < rs.length; i++) expect(Math.abs(rs[i]! - rs[i - 1]!)).toBeLessThanOrEqual(9);
      }
  });

  it('every bass note sounds below the lowest chord note playing with it, in every key, for each caller\'s home range', () => {
    // Progression-id, modulation, tap-beat's band and lesson loops: 52–75; mode-id's band: its register, 48–76 in tests.
    for (const [lo, hi] of [[52, 75], [48, 76]] as const)
      for (const key of [...KEYS.major, ...KEYS.minor])
        for (const loop of loops) {
          const es = arrangement({ ...base, key, progression: loop, bars: loop.length, tonicMidi: tonicMidiInRange(key, lo, hi) });
          for (const b of es.filter((e) => e.part === 'bass')) {
            const under = es.filter((e) => e.part === 'chords' && e.time < b.time + b.duration - 1e-9 && e.time + e.duration > b.time + 1e-9);
            expect(under.length).toBeGreaterThan(0);
            expect(b.midi).toBeLessThan(Math.min(...under.map((e) => e.midi)));
          }
        }
    // Modulation: the new key's bass moves with the change, so it stays under the new chords too.
    for (let seed = 0; seed < 200; seed++) {
      const q = generate({ id: 'm', kind: 'modulation', params: { moves: [...MODULATION_MOVES], bpm: [90, 90], style: 'ballad', timbres: ['piano'] } }, seed) as ModulationQuestion;
      for (const b of q.prompt.filter((e) => e.part === 'bass')) {
        const under = q.prompt.filter((e) => e.part === 'chords' && e.time < b.time + b.duration - 1e-9 && e.time + e.duration > b.time + 1e-9);
        expect(b.midi).toBeLessThan(Math.min(...under.map((e) => e.midi)));
      }
    }
  });
});
