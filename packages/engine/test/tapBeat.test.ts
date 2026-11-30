// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { arrangement, generate, KIND_REGISTRY, parseTapAnswer, scoreTake, takeLean, tonicMidiInRange, type TapBeatParams, type TapBeatQuestion } from '../src';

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

  it('Review fix: over 300 seeds no note before the last in a phrase\'s second bar is a 1 or 5', () => {
    for (let seed = 0; seed < 300; seed++) {
      const q = tap('phrase-end', seed, { ...params('phrase-end'), bars: 9 });
      const beat = 60 / q.bpm;
      const melody = q.groove.filter((e) => !e.voice);
      for (let p = 0; p < 4; p++) {
        const second = melody.filter((e) => e.time >= (8 + 8 * p) * beat - 1e-9 && e.time < (12 + 8 * p) * beat - 1e-9);
        for (const e of second.slice(0, -1)) expect([0, 7]).not.toContain((((e.midi - q.tonicMidi) % 12) + 12) % 12);
      }
    }
  });

  it('downbeat targets beat 1 of bars 2 to 5; skills by target', () => {
    const q = tap('downbeat', 3);
    expect(q.targets.map((t) => Math.round(t / (60 / q.bpm)))).toEqual([4, 8, 12, 16]);
    expect(q.skillIds).toEqual(['rhythm.downbeat']);
    expect(KIND_REGISTRY['tap-beat'].skills(params('phrase-end'))).toEqual(['rhythm.phrase-end']);
    expect(KIND_REGISTRY['tap-beat'].skills({ ...params('downbeat'), groove: 'arrangement' })).toEqual(['rhythm.downbeat-band']);
    expect(KIND_REGISTRY['tap-beat'].testOut).toBe(false);
  });

  it('the click groove is unchanged: the stored v1 questions, now v2 (only the band changed), regenerate, with or without `groove: \'click\'`', () => {
    const stored = JSON.parse(readFileSync(new URL('./fixtures/tap-beat-v2.json', import.meta.url), 'utf8')) as TapBeatQuestion[];
    for (const q of stored) {
      expect(generate({ id: q.templateId, kind: 'tap-beat', params: q.params }, q.seed)).toEqual(q);
      expect({ ...tap(q.params.target, q.seed, { ...q.params, groove: 'click' }), params: 0, templateId: 0 }).toEqual({ ...q, params: 0, templateId: 0 });
    }
  });

  it('beat 1\'s click stands about 4 dB over the others, its main cue', () => {
    const clicks = tap('beat', 3, { ...params('beat'), bars: 9 }).groove.filter((e) => e.voice === 'click');
    const [one, rest] = [clicks.filter((_, i) => i % 4 === 0), clicks.filter((_, i) => i % 4 !== 0)];
    expect(new Set(one.map((e) => e.velocity)).size).toBe(1);
    expect(new Set(rest.map((e) => e.velocity)).size).toBe(1);
    expect(20 * Math.log10(one[0]!.velocity / rest[0]!.velocity)).toBeGreaterThanOrEqual(4);
  });

  it('the arrangement groove: count-in clicks, then the pop I–V–vi–IV band in the key, with the click groove\'s downbeats', () => {
    for (let seed = 0; seed < 100; seed++) {
      const p = { ...params('downbeat'), bars: 9 };
      const q = tap('downbeat', seed, { ...p, groove: 'arrangement' });
      const click = tap('downbeat', seed, p);
      const bar = (4 * 60) / q.bpm;
      expect([q.key, q.bpm, q.timbre]).toEqual([click.key, click.bpm, click.timbre]);
      expect(q.tonicMidi).toBe(tonicMidiInRange(q.key, 52, 75)); // the band's home, as the other band exercises
      expect(q.targets).toEqual(click.targets);
      const countIn = q.groove.filter((e) => e.time < bar - 1e-9);
      expect(countIn.map((e) => e.voice)).toEqual(['click', 'click', 'click', 'click']);
      const band = arrangement({ key: q.key, progression: ['I', 'V', 'vi', 'IV'], bpm: q.bpm, bars: 8, style: 'pop', seed, tonicMidi: q.tonicMidi, timbres: { chords: q.timbre } });
      expect(q.groove.slice(4)).toEqual(band.map((e) => ({ ...e, time: e.time + bar })));
      expect(q.groove.some((e) => e.part === 'melody')).toBe(false);
      expect(q.skillIds).toEqual(['rhythm.downbeat-band']);
    }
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

  it('a steady lean past the window is told apart from scattered taps', () => {
    const late = q.targets.map((t) => startsAt + t + 0.18 + 0.2);
    expect(scoreTake(q, late, startsAt, 180)).toBe('0/16 x16 -ms');
    expect(takeLean(q, late, startsAt, 180)).toBe(200);
    expect(takeLean(q, q.targets.map((t) => startsAt + t - 0.15), startsAt, 0)).toBe(-150);
    expect(takeLean(q, q.targets.map((t) => startsAt + t + 0.18), startsAt, 180)).toBeNull(); // on time
    expect(takeLean(q, q.targets.slice(0, 8).map((t) => startsAt + t + 0.2), startsAt, 0)).toBeNull(); // half the beats
    // Steady with a little scatter (±30 ms around 0.2 s late): still steady.
    expect(takeLean(q, q.targets.map((t, i) => startsAt + t + 0.2 + (i % 2 ? 0.03 : -0.03)), startsAt, 0)).toBe(200);
    // Drifting from on time to 0.26 s late: not steady, so no "recalibrate" advice.
    const n = q.targets.length;
    expect(takeLean(q, q.targets.map((t, i) => startsAt + t + (0.26 * i) / (n - 1)), startsAt, 0)).toBeNull();
  });

  it('Review fix: taps along the count-in are not scored', () => {
    const beat = 60 / q.bpm;
    const countIn = [0, 1, 2, 3].map((i) => startsAt + i * beat + 0.18);
    expect(scoreTake(q, [...countIn, ...q.targets.map((t) => startsAt + t + 0.18)], startsAt, 180)).toBe('16/16 x0 0ms');
  });

  it('Review fix: tapping beat 1 and beat 3 of every second bar fails phrase endings at 9 bars', () => {
    for (let seed = 0; seed < 50; seed++) {
      const p = tap('phrase-end', seed, { ...params('phrase-end'), bars: 9 });
      const beat = 60 / p.bpm;
      const taps = [0, 1, 2, 3].flatMap((i) => [8 + 8 * i, 10 + 8 * i]).map((b) => startsAt + b * beat);
      const a = scoreTake(p, taps, startsAt, 0);
      expect(a).toBe('4/4 x4 0ms');
      expect(grade(p, a)).toBe(false);
    }
  });

  it('parses the answer: 80% hits, extra taps up to 15% of the targets (at least 1), median within 60 ms', () => {
    expect(parseTapAnswer('14/16 x1 -35ms')).toEqual({ hits: 14, targets: 16, extra: 1, medianMs: -35 });
    expect(grade(q, '13/16 x0 0ms')).toBe(true);
    expect(grade(q, '12/16 x0 0ms')).toBe(false);
    expect(grade(q, '16/16 x3 0ms')).toBe(false);
    expect(grade(q, '16/16 x2 60ms')).toBe(true);
    expect(grade(q, '16/16 x0 -61ms')).toBe(false);
    expect(grade(q, '4/4 x0 0ms')).toBe(false); // not this question's targets
    const down = tap('downbeat', 1, { ...params('downbeat'), bars: 9 });
    expect(grade(down, '8/8 x1 0ms')).toBe(true);
    expect(grade(down, '8/8 x2 0ms')).toBe(false);
    expect(grade(q, 'nonsense')).toBe(false);
  });
});
