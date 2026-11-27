import { describe, expect, it } from 'vitest';
import { MAJOR_KEYS, cadence, degreeToMidi, keyId, noteName, tonicMidiInRange, type Degree } from '../src/theory';

const C = { tonic: 0, mode: 'major' } as const;
const Fs = { tonic: 6, mode: 'major' } as const;
const DEGREES: Degree[] = ['1', '2', '3', '4', '5', '6', '7'];

describe('theory', () => {
  it('degreeToMidi', () => {
    expect([degreeToMidi(C, '1', 60), degreeToMidi(C, '3', 60), degreeToMidi(C, '5', 60), degreeToMidi(C, '7', 60)]).toEqual([60, 64, 67, 71]);
    expect(degreeToMidi(Fs, '7', 66)).toBe(77);
  });
  it('noteName', () => {
    expect(noteName(77, Fs, 'letter')).toBe('E#');
    expect(noteName(70, { tonic: 5, mode: 'major' }, 'letter')).toBe('Bb');
    expect(noteName(60, C, 'fixed-do')).toBe('do');
    expect(noteName(66, Fs, 'fixed-do')).toBe('fa#');
    expect(noteName(61, { tonic: 1, mode: 'major' }, 'fixed-do')).toBe('reb');
  });
  it('keyId / tonicMidiInRange', () => {
    expect(keyId(Fs)).toBe('F#:major');
    expect(tonicMidiInRange(Fs, 60, 90)).toBe(66);
    expect(tonicMidiInRange(C, 61, 90)).toBe(72);
  });
  it('cadence', () => {
    const ev = cadence(C, 60);
    const times = [0, 0.6, 1.2, 1.8];
    const pcs = [[0, 4, 7], [5, 9, 0], [7, 11, 2], [0, 4, 7]];
    times.forEach((t, i) => {
      const set = new Set(ev.filter((e) => Math.abs(e.time - t) < 1e-9).map((e) => e.midi % 12));
      expect(set).toEqual(new Set(pcs[i]));
    });
    expect(ev.every((e) => e.duration > 0 && e.velocity > 0 && e.velocity <= 1)).toBe(true);
  });
  it('major scale offsets for all keys', () => {
    expect(MAJOR_KEYS).toHaveLength(12);
    const off = [0, 2, 4, 5, 7, 9, 11];
    for (const k of MAJOR_KEYS) for (const [i, d] of DEGREES.entries()) expect(degreeToMidi(k, d, 66) - 66).toBe(off[i]);
  });
});
