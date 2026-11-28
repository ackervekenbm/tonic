import { describe, expect, it } from 'vitest';
import { createAudioEngine, type Drone } from '../src/audio/engine';

// The native module needs libasound.so.2. In CI it must load (the test fails otherwise);
// locally a missing library only skips this file.
const nwa = await import('node-web-audio-api').catch((e: Error) => {
  if (process.env.CI) throw e;
  return e;
});
const loadError = nwa instanceof Error ? nwa : null;
const RATE = 22050;

// Goertzel magnitude at `hz` over `n` samples from `from` seconds.
function level(x: Float32Array, from: number, n: number, hz: number) {
  const s = x.subarray(Math.round(from * RATE), Math.round(from * RATE) + n);
  let re = 0, im = 0;
  s.forEach((v, i) => ((re += v * Math.cos((2 * Math.PI * hz * i) / RATE)), (im -= v * Math.sin((2 * Math.PI * hz * i) / RATE))));
  return Math.hypot(re, im) / n;
}
const maxJump = (x: Float32Array) => x.reduce((m, v, i) => (i ? Math.max(m, Math.abs(v - x[i - 1]!)) : m), 0);
/** Runs `fn` with the render paused at `t` seconds. */
const at = (ctx: OfflineAudioContext, t: number, fn: () => void) => void ctx.suspend(t).then(() => (fn(), ctx.resume()));

function render(play: (e: ReturnType<typeof createAudioEngine>, ctx: OfflineAudioContext) => void) {
  const { OfflineAudioContext } = nwa as typeof import('node-web-audio-api');
  const ctx = new OfflineAudioContext(1, RATE, RATE) as unknown as globalThis.OfflineAudioContext;
  const engine = createAudioEngine({ contextFactory: () => ctx, fetchBuffer: () => Promise.reject(new Error('unused')) });
  play(engine, ctx);
  return ctx.startRendering().then((b) => b.getChannelData(0));
}
const rms = (x: Float32Array, from: number, to: number) => {
  const s = x.subarray(Math.round(from * RATE), Math.round(to * RATE));
  return Math.sqrt(s.reduce((a, v) => a + v * v, 0) / s.length);
};
function dominantHz(x: Float32Array, from: number, n: number) {
  const s = x.subarray(Math.round(from * RATE), Math.round(from * RATE) + n);
  let best = 0, bestMag = 0;
  for (let k = 1; k < n / 2; k++) {
    let re = 0, im = 0;
    for (let i = 0; i < n; i++) {
      const a = (2 * Math.PI * k * i) / n;
      re += s[i]! * Math.cos(a);
      im -= s[i]! * Math.sin(a);
    }
    const mag = re * re + im * im;
    if (mag > bestMag) [best, bestMag] = [k, mag];
  }
  return (best * RATE) / n;
}

describe.skipIf(loadError)(`engine render${loadError ? ` (skipped: node-web-audio-api failed to load: ${loadError.message})` : ''}`, () => {
  it('renders a clean 440 Hz synth note that releases to silence', async () => {
    const x = await render((e) => e.play([{ midi: 69, time: 0, duration: 0.5, velocity: 0.8 }], 'synth'));
    expect(rms(x, 0.05, 0.5)).toBeGreaterThan(0.01);
    expect(Math.abs(dominantHz(x, 0.06, 4096) - 440) / 440).toBeLessThan(0.03);
    expect(rms(x, 0.9, 1)).toBeLessThan(0.001);
  });

  it.each(['organ', 'pluck'] as const)('%s renders audibly and a C major chord does not clip', async (timbre) => {
    const notes = [48, 60, 64, 67].map((midi) => ({ midi, time: 0, duration: 0.5, velocity: 1 }));
    const x = await render((e) => e.play(notes, timbre));
    expect(rms(x, 0.06, 0.3)).toBeGreaterThan(0.01);
    expect(Math.max(...x.map(Math.abs))).toBeLessThan(1);
    expect(rms(x, 0.95, 1)).toBeLessThan(0.001);
  });

  it.each([['click', 0.03], ['kick', 0.12]] as const)('%s renders audibly, under 1, and stops after its length', async (voice, length) => {
    const x = await render((e) => e.play([{ midi: 0, time: 0, duration: 0.5, velocity: 1 }], voice));
    expect(rms(x, 0.05, 0.05 + length)).toBeGreaterThan(0.05);
    expect(Math.max(...x.map(Math.abs))).toBeLessThan(1);
    expect(rms(x, 0.06 + length, 0.5)).toBeLessThan(0.001);
  });

  it('a drone is audible under 1, and set() moves it from C3 + G3 to G3 + D4 with no click', async () => {
    const x = await render((e, ctx) => {
      const d = e.drone(0, { gain: 1 });
      at(ctx, 0.5, () => d.set(7));
    });
    expect(rms(x, 0.1, 0.5)).toBeGreaterThan(0.05);
    expect(Math.max(...x.map(Math.abs))).toBeLessThan(1);
    expect(maxJump(x)).toBeLessThan(0.1);
    const c3 = 130.81, d4 = 293.66;
    expect(level(x, 0.1, 8192, c3)).toBeGreaterThan(0.02);
    expect(level(x, 0.1, 8192, d4)).toBeLessThan(0.005);
    expect(level(x, 0.6, 8192, d4)).toBeGreaterThan(0.02);
    expect(level(x, 0.6, 8192, c3)).toBeLessThan(0.005);
  });

  // One suspend per render: a second one can fail to apply in node-web-audio-api 2.2.0 under load.
  it.each([
    ['stop()', (d: Drone) => d.stop()],
    ['stopAll()', (_: Drone, e: ReturnType<typeof createAudioEngine>) => e.stopAll()],
  ] as const)('a drone stops on %s', async (_, end) => {
    let d: Drone | undefined;
    const x = await render((e, ctx) => {
      const drone = (d = e.drone(9, { gain: 0.5, timbre: 'synth' }));
      at(ctx, 0.5, () => end(drone, e));
    });
    expect(d!.stopped).toBe(true);
    expect(rms(x, 0.1, 0.5)).toBeGreaterThan(0.02);
    expect(rms(x, 0.6, 1)).toBeLessThan(0.001);
  });

  it('setGain changes a drone\'s level', async () => {
    const x = await render((e, ctx) => {
      const d = e.drone(2, { gain: 0.8 });
      at(ctx, 0.5, () => d.setGain(0.2));
    });
    expect(rms(x, 0.6, 1)).toBeLessThan(rms(x, 0.1, 0.5) / 3);
    expect(rms(x, 0.6, 1)).toBeGreaterThan(0.005);
  });
});
