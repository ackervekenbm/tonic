import { describe, expect, it } from 'vitest';
import { analyseKey, mirexScore, type KeyAnalysis } from '../src/analyser';
import { renderSynth } from './fixtures/synth';
import { PROGRESSIONS, arrangement, cadenceLoop } from './fixtures/songs';

const SR = 11025;
const noNaN = (r: KeyAnalysis) => {
  const nums = [r.tuningCents, ...r.candidates.map((c) => c.confidence), ...r.timeline.flatMap((s) => [s.start, s.end, s.confidence])];
  expect(nums.every(Number.isFinite)).toBe(true);
};

describe('analyseKey', () => {
  it('finds C major from a cadence loop', () => {
    const r = analyseKey(renderSynth({ sr: SR, events: cadenceLoop(0, PROGRESSIONS.major.cadence, 20) }), SR);
    expect(r.best).toMatchObject({ tonic: 0, mode: 'major' });
    expect(r.best!.confidence).toBeGreaterThan(0.5);
    expect(r.clear).toBe(true);
    expect(r.candidates).toHaveLength(3);
    noNaN(r);
  });

  it('finds A minor from an i-iv-V-i loop', () => {
    const r = analyseKey(renderSynth({ sr: SR, events: cadenceLoop(9, PROGRESSIONS.minor.cadence, 20) }), SR);
    expect(r.best).toMatchObject({ tonic: 9, mode: 'minor' });
  });

  it('hears G as home in a mixolydian groove over a G pedal', () => {
    const ev = cadenceLoop(7, PROGRESSIONS.mixolydian.cadence, 20);
    for (let t = 0; t < 20; t += 1) ev.push({ midi: 31, start: t, dur: 0.95, gain: 0.3 });
    const r = analyseKey(renderSynth({ sr: SR, events: ev }), SR);
    expect(r.best?.tonic).toBe(7);
    expect(['mixolydian', 'major']).toContain(r.best?.mode);
  });

  it('follows a modulation from C major to D major in the timeline', () => {
    const ev = [...arrangement(0, 'major', 30), ...arrangement(2, 'major', 30).map((e) => ({ ...e, start: e.start + 30 }))];
    const r = analyseKey(renderSynth({ sr: SR, events: ev }), SR);
    expect(r.timeline[0]).toMatchObject({ start: 0, tonic: 0, mode: 'major' });
    expect(r.timeline.at(-1)).toMatchObject({ tonic: 2, mode: 'major' });
    expect(r.timeline.at(-1)!.end).toBeCloseTo(60, 0);
    noNaN(r);
  });

  it('gives no clear key for silence, noise or a chromatic cluster', () => {
    const cluster = Array.from({ length: 12 }, (_, i) => ({ midi: 60 + i, start: 0, dur: 20, gain: 0.05 }));
    const quiet = cadenceLoop(0, PROGRESSIONS.major.cadence, 20).map((e) => ({ ...e, gain: 0.001 }));
    for (const x of [new Float32Array(SR * 20), renderSynth({ sr: SR, events: [], length: 20, noise: 0.1 }), renderSynth({ sr: SR, events: cluster }), renderSynth({ sr: SR, events: quiet })]) {
      const r = analyseKey(x, SR);
      expect(r).toMatchObject({ best: null, clear: false });
      noNaN(r);
    }
  });

  it('keeps the key when the recording is 40 cents sharp', () => {
    const r = analyseKey(renderSynth({ sr: SR, events: arrangement(9, 'minor', 20), detuneCents: 40, noise: 0.03 }), SR);
    expect(r.tuningCents).toBeGreaterThanOrEqual(30);
    expect(r.best).toMatchObject({ tonic: 9, mode: 'minor' });
  });

  it('stops at the next window once aborted', () => {
    const signal = { aborted: false };
    const progress: number[] = [];
    const r = analyseKey(renderSynth({ sr: SR, events: cadenceLoop(0, PROGRESSIONS.major.cadence, 40) }), SR, {
      signal,
      onProgress: (f) => { progress.push(f); signal.aborted = true; },
    });
    expect(progress).toHaveLength(1);
    expect(r.best).toBeNull();
  });
});

describe('mirexScore', () => {
  const C = { tonic: 0, mode: 'major' } as const;
  it.each([
    [{ tonic: 0, mode: 'major' }, 1],
    [{ tonic: 7, mode: 'major' }, 0.5],
    [{ tonic: 5, mode: 'major' }, 0.5],
    [{ tonic: 9, mode: 'minor' }, 0.3],
    [{ tonic: 0, mode: 'minor' }, 0.2],
    [{ tonic: 2, mode: 'major' }, 0],
    [{ tonic: 4, mode: 'minor' }, 0],
  ] as const)('%o against C major scores %d', (guess, score) => expect(mirexScore(guess, C)).toBe(score));
  it('scores relative major against a minor truth', () => expect(mirexScore({ tonic: 0, mode: 'major' }, { tonic: 9, mode: 'minor' })).toBe(0.3));
});
