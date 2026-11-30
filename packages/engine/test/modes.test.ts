// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { describe, expect, it } from 'vitest';
import {
  KEYS, MINOR_KEYS, MODE_OFFSETS, cadence, degreeLabel, degreeSpoken, degreeToMidi, generateDegreeId, generateDictation, generateHum,
  KIND_REGISTRY, keyId, keySignature, noteName, scaleOf, triad, type DegreeIdParams, type DictationParams, type HumParams, type Mode,
} from '../src';

const Am = { tonic: 9, mode: 'minor' } as const;
const Ddor = { tonic: 2, mode: 'dorian' } as const;
const Gmix = { tonic: 7, mode: 'mixolydian' } as const;
const all = ['piano', 'synth', 'organ', 'pluck'] as const;
const at = (ev: ReturnType<typeof cadence>, t: number) => ev.filter((e) => Math.abs(e.time - t) < 1e-9).map((e) => e.midi);

describe('modes in theory', () => {
  it('degrees, labels and spoken names', () => {
    expect(degreeToMidi(Am, '3', 57)).toBe(60);
    expect(degreeLabel('minor', '3')).toBe('♭3');
    expect(degreeLabel('mixolydian', '7')).toBe('♭7');
    expect(degreeLabel('dorian', '6')).toBe('6');
    expect(degreeLabel(Am, '6')).toBe('♭6');
    expect(degreeLabel('major', '7')).toBe('7');
    expect(degreeSpoken('minor', '3')).toBe('flat 3');
    expect(degreeSpoken('minor', '5')).toBe('5');
    // Never a sharp: every mode degree is the major one or a half step below.
    (Object.keys(MODE_OFFSETS) as Mode[]).forEach((m) => MODE_OFFSETS[m].forEach((o, i) => expect(MODE_OFFSETS.major[i]! - o).toBeGreaterThanOrEqual(0)));
  });
  it('keys, spelling and signatures', () => {
    expect(MINOR_KEYS).toHaveLength(12);
    expect(keyId(Am)).toBe('A:minor');
    expect(keyId({ tonic: 0, mode: 'major' })).toBe('C:major');
    expect(MINOR_KEYS.map((k) => keyId(k).split(':')[0])).toEqual(['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B']);
    expect(keyId(Gmix)).toBe('G:mixolydian');
    expect(scaleOf(Gmix)).toEqual(['G', 'A', 'B', 'C', 'D', 'E', 'F']);
    expect(scaleOf(Ddor)).toEqual(['D', 'E', 'F', 'G', 'A', 'B', 'C']);
    expect(keySignature(Am)).toEqual({ sharps: 0, flats: 0 });
    expect(keySignature(Ddor)).toEqual({ sharps: 0, flats: 0 });
    expect(keySignature(Gmix)).toEqual({ sharps: 0, flats: 0 });
    expect(keySignature({ tonic: 4, mode: 'minor' })).toEqual({ sharps: 1, flats: 0 });
    expect(keySignature({ tonic: 3, mode: 'minor' })).toEqual({ sharps: 0, flats: 6 });
    expect(noteName(72, Am, 'letter')).toBe('C');
    expect([60, 62, 64, 65, 67, 69, 71].map((m) => noteName(m, Ddor, 'letter'))).toEqual(['C', 'D', 'E', 'F', 'G', 'A', 'B']);
    expect(noteName(70, { tonic: 7, mode: 'minor' }, 'letter')).toBe('Bb');
    // The leading tone is spelled from the 7th letter.
    expect(noteName(61, { tonic: 2, mode: 'minor' }, 'letter')).toBe('C#');
    expect(noteName(66, { tonic: 7, mode: 'minor' }, 'letter')).toBe('F#');
    expect(noteName(71, { tonic: 0, mode: 'minor' }, 'letter')).toBe('B');
    expect(noteName(68, Am, 'letter')).toBe('G#');
  });
  it('cadences: minor i–iv–V–i with G♯, Mixolydian I–♭VII–IV–I, Dorian i–♭VII–IV–i, Aeolian i–♭VII–iv–i', () => {
    const am = cadence(Am, 57);
    expect(at(am, 0)).toEqual([45, 57, 60, 64]);
    expect(at(am, 0.6)).toEqual([50, 57, 62, 65]); // D minor over D, A held
    expect(at(am, 1.2)).toEqual([52, 56, 59, 64]); // E G♯ B over E
    expect(at(am, 1.8)).toEqual([45, 57, 60, 64]);
    const pcs = (ev: ReturnType<typeof cadence>) => [0, 0.6, 1.2, 1.8].map((t) => at(ev, t).map((m) => m % 12));
    const g = cadence(Gmix, 55);
    expect(pcs(g)).toEqual([[7, 7, 11, 2], [5, 9, 0, 5], [0, 7, 0, 4], [7, 7, 11, 2]]); // G F C G
    const d = cadence(Ddor, 50);
    expect(pcs(d)).toEqual([[2, 2, 5, 9], [0, 4, 7, 0], [7, 2, 7, 11], [2, 2, 5, 9]]); // Dm C G Dm, G major's B on top
    // Aeolian (natural minor): i–♭VII–iv–i, no G♯; other modes ignore `natural`.
    const aeo = cadence(Am, 57, true);
    expect(pcs(aeo)).toEqual([[9, 9, 0, 4], [7, 11, 2, 7], [2, 9, 2, 5], [9, 9, 0, 4]]);
    expect(cadence(Gmix, 55, true)).toEqual(g);
    [am, g, d, aeo].forEach((ev) => expect(ev).toHaveLength(16));
    expect(triad(Am, 'V', 57)).toEqual([52, 64, 68, 71]);
    expect(triad(Am, 'I', 57)).toEqual([45, 57, 60, 64]);
  });
  it('every cadence is voice-led: the bass on the roots within an octave below home, upper voices near home moving at most 3 half steps, no parallel fifths or octaves, home chord first and last', () => {
    const chordsOf = (ev: ReturnType<typeof cadence>) => [0, 0.6, 1.2, 1.8].map((t) => at(ev, t));
    for (const ev of [...(['major', 'minor', 'mixolydian', 'dorian'] as const).map((mode) => cadence({ tonic: 0, mode }, 60)), cadence(Am, 60, true)]) {
      const chords = chordsOf(ev);
      expect(chords[3]).toEqual(chords[0]);
      for (const [bass, ...upper] of chords) {
        expect(bass! >= 46 && bass! <= 55).toBe(true);
        for (const m of upper) expect(m >= 58 && m <= 70).toBe(true);
      }
      for (let i = 1; i < 4; i++) for (let v = 1; v < 4; v++) expect(Math.abs(chords[i]![v]! - chords[i - 1]![v]!)).toBeLessThanOrEqual(3);
      // No parallel fifths or octaves between any two voices that move.
      for (let i = 1; i < 4; i++) for (let a = 0; a < 4; a++) for (let b = a + 1; b < 4; b++) {
        const [p, q] = [chords[i - 1]!, chords[i]!].map((c) => (c[b]! - c[a]!) % 12);
        const moved = chords[i - 1]![a] !== chords[i]![a] || chords[i - 1]![b] !== chords[i]![b];
        expect(moved && p === q && (p === 7 || p === 0)).toBe(false);
      }
    }
  });
});

describe('modes in the generators', () => {
  const base: DegreeIdParams = { degrees: ['1', '2', '3', '4', '5', '6', '7'], timbres: [...all], register: [48, 72] };
  it('degree-id in minor: minor keys, cadence and skills', () => {
    for (let s = 0; s < 50; s++) {
      const q = generateDegreeId('t', { ...base, mode: 'minor' }, s);
      expect(q.key.mode).toBe('minor');
      expect(q.skillIds).toEqual([`degree.${q.answer}.minor`]);
      expect(q.context).toEqual(cadence(q.key, q.tonicMidi));
      expect(q.prompt[0]!.midi).toBe(degreeToMidi(q.key, q.answer, q.tonicMidi));
      // The same draws as major: only the mode changes.
      const major = generateDegreeId('t', base, s);
      expect([q.key.tonic, q.answer, q.timbre, q.tonicMidi]).toEqual([major.key.tonic, major.answer, major.timbre, major.tonicMidi]);
      expect((q.params as { skillOf: Record<string, string> }).skillOf['3']).toBe('degree.3.minor');
    }
    expect(new Set(Array.from({ length: 200 }, (_, s) => keyId(generateDegreeId('t', { ...base, mode: 'dorian' }, s).key))).size).toBe(12);
    expect(generateDegreeId('t', { ...base, mode: 'minor', voice: 'bass' }, 1).skillIds[0]).toMatch(/^bass\.[1-7]\.minor$/);
    expect(KIND_REGISTRY['degree-id'].skills({ ...base, mode: 'mixolydian' })).toContain('degree.7.mixolydian');
  });
  it('staged on piano, a minor question is the same question', () => {
    for (let s = 0; s < 50; s++) {
      const full = generateDegreeId('t', { ...base, mode: 'minor' }, s);
      const piano = generateDegreeId('t', { ...base, mode: 'minor', timbres: ['piano'] }, s);
      expect({ ...piano, timbre: 0, params: 0 }).toEqual({ ...full, timbre: 0, params: 0 });
    }
  });
  const hum: HumParams = { degrees: ['1', '3', '5', '7'], register: [48, 76], timbres: [...all] };
  const dict: DictationParams = { length: [9, 16], degrees: ['1', '2', '3', '4', '5', '6', '7'], start: 'any', maxLeap: 3, register: [48, 76], timbres: [...all], skill: 'melody.long' };
  it('without a mode, hum and dictation are unchanged (values from before modes)', () => {
    expect([0, 1, 2, 3, 4].map((s) => { const q = generateHum('h', hum, s); return [q.key!.tonic, q.answer, q.timbre]; }))
      .toEqual([[3, '1', 'piano'], [7, '5', 'piano'], [8, '3', 'synth'], [8, '3', 'piano'], [11, '1', 'synth']]);
    expect([0, 1, 2].map((s) => { const q = generateDictation('d', dict, s); return [q.key.tonic, q.answer]; }))
      .toEqual([[3, '2-3-4-3-2-1-7-6-2-1'], [7, '7-1-2-3-6-5-4-3-2-1-5-6-5'], [8, '6-7-1-1-2-7-1-6-5-7-1']]); // generator v4
    for (let s = 0; s < 30; s++) {
      expect({ ...generateHum('h', { ...hum, mode: 'major' }, s), params: 0 }).toEqual({ ...generateHum('h', hum, s), params: 0 });
      expect({ ...generateDictation('d', { ...dict, mode: 'major' }, s), params: 0 }).toEqual({ ...generateDictation('d', dict, s), params: 0 });
    }
  });
  it('hum and dictation in a mode', () => {
    const h = generateHum('h', { ...hum, mode: 'minor' }, 3);
    expect(h.key!.mode).toBe('minor');
    expect(h.skillIds).toEqual([`degree.${h.answer}.minor`]);
    expect(KIND_REGISTRY.hum.skills({ ...hum, mode: 'dorian' })).toEqual(['degree.1.dorian', 'degree.3.dorian', 'degree.5.dorian', 'degree.7.dorian']);
    const q = generateDictation('d', { ...dict, mode: 'mixolydian' }, 2);
    expect(q.key.mode).toBe('mixolydian');
    expect(q.skillIds).toEqual(['melody.long']);
    expect(q.context).toEqual(cadence(q.key, q.tonicMidi));
    expect(q.prompt.map((e) => (e.midi - q.tonicMidi + 24) % 12)).toEqual(q.notes.map((d) => degreeToMidi(q.key, d, q.tonicMidi) - q.tonicMidi));
    expect(KEYS.mixolydian).toHaveLength(12);
  });
});
