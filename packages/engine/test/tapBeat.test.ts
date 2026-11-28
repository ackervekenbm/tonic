import { describe, expect, it } from 'vitest';
import { generate, KIND_REGISTRY, parseTapAnswer, scoreTake, type TapBeatParams, type TapBeatQuestion } from '../src';

const params = (target: TapBeatParams['target'], timbres: TapBeatParams['timbres'] = ['piano', 'synth', 'organ', 'pluck']): TapBeatParams =>
  ({ target, bpm: [70, 110], bars: 5, register: [48, 76], timbres });
const tap = (target: TapBeatParams['target'], seed: number, p = params(target)) => generate({ id: 't', kind: 'tap-beat', params: p }, seed) as TapBeatQuestion;
const grade = (q: TapBeatQuestion, a: string) => KIND_REGISTRY['tap-beat'].grade(q, a);

describe('tap-beat groove', () => {
  it('Review Focus 4: no events after `bars` bars; clicks on every beat, kicks on 1 and 3 from bar 2', () => {
    for (let seed = 0; seed < 200; seed++) {
      const q = tap('beat', seed);
      const beat = 60 / q.bpm;
      expect(q.bpm).toBeGreaterThanOrEqual(70);
      expect(q.bpm).toBeLessThanOrEqual(110);
      for (const e of q.groove) expect(e.time + e.duration).toBeLessThanOrEqual(5 * 4 * beat + 1e-9);
      expect(q.groove.filter((e) => e.voice === 'click')).toHaveLength(20);
      expect(q.groove.filter((e) => e.voice === 'kick').map((e) => Math.round(e.time / beat))).toEqual([4, 6, 8, 10, 12, 14, 16, 18]);
      // Bar 1 is the count-in: clicks only.
      expect(q.groove.filter((e) => e.time < 4 * beat - 1e-9).every((e) => e.voice === 'click')).toBe(true);
      expect(q.targets).toHaveLength(16);
      expect(q.context).toEqual([]);
      expect(q.prompt).toEqual([]);
    }
  });

  it('Review Focus 4: phrase-end targets fall on each phrase\'s last note (beat 1 or 3 of its second bar, then a rest), on 1 or 5', () => {
    for (let seed = 0; seed < 200; seed++) {
      const q = tap('phrase-end', seed);
      const beat = 60 / q.bpm;
      const melody = q.groove.filter((e) => !e.voice);
      expect(q.targets).toHaveLength(2);
      q.targets.forEach((t, p) => {
        const phrase = melody.filter((e) => e.time >= (4 + 8 * p) * beat - 1e-9 && e.time < (12 + 8 * p) * beat - 1e-9);
        const last = phrase.at(-1)!;
        expect(last.time).toBe(t);
        expect([8, 10, 16, 18]).toContain(Math.round(t / beat));
        // One note a beat up to the last; the last is home or 5.
        phrase.forEach((e, i) => expect(Math.round(e.time / beat)).toBe(4 + 8 * p + i));
        expect([0, 7]).toContain((((last.midi - q.tonicMidi) % 12) + 12) % 12);
      });
    }
  });

  it('downbeat targets beat 1 of bars 2 to 5; skills by target', () => {
    const q = tap('downbeat', 3);
    expect(q.targets.map((t) => Math.round(t / (60 / q.bpm)))).toEqual([4, 8, 12, 16]);
    expect(q.skillIds).toEqual(['rhythm.downbeat']);
    expect(KIND_REGISTRY['tap-beat'].skills(params('phrase-end'))).toEqual(['rhythm.phrase-end']);
    expect(KIND_REGISTRY['tap-beat'].testOut).toBe(false);
  });

  it('staged on piano it is the same groove', () => {
    for (let seed = 0; seed < 50; seed++)
      expect({ ...tap('beat', seed, params('beat', ['piano'])), timbre: 0, params: 0 }).toEqual({ ...tap('beat', seed), timbre: 0, params: 0 });
  });
});

describe('tap-beat grading', () => {
  const q = tap('beat', 1);
  const startsAt = 10;
  it('Review Focus 4: zero taps is wrong, without an exception', () => {
    const a = scoreTake(q, [], startsAt, 180);
    expect(a).toBe('0/16 x0 -ms');
    expect(grade(q, a)).toBe(false);
  });

  it('Review Focus 4: perfectly timed taps on a device 180 ms late are right', () => {
    const a = scoreTake(q, q.targets.map((t) => startsAt + t + 0.18), startsAt, 180);
    expect(a).toBe('16/16 x0 0ms');
    expect(grade(q, a)).toBe(true);
    expect(grade(q, q.answer)).toBe(true);
  });

  it('parses the answer: 80% hits, at most 2 extra, median within 60 ms', () => {
    expect(parseTapAnswer('14/16 x1 -35ms')).toEqual({ hits: 14, targets: 16, extra: 1, medianMs: -35 });
    expect(grade(q, '13/16 x0 0ms')).toBe(true);
    expect(grade(q, '12/16 x0 0ms')).toBe(false);
    expect(grade(q, '16/16 x3 0ms')).toBe(false);
    expect(grade(q, '16/16 x2 60ms')).toBe(true);
    expect(grade(q, '16/16 x0 -61ms')).toBe(false);
    expect(grade(q, '4/4 x0 0ms')).toBe(false); // not this question's targets
    expect(grade(q, 'nonsense')).toBe(false);
  });
});
