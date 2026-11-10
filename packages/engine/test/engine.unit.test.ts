import { describe, expect, it, vi } from 'vitest';
import { createAudioEngine } from '../src/audio/engine';

// Minimal BaseAudioContext stand-in: records which source types were created.
function fakeContext() {
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, setTargetAtTime() {}, cancelAndHoldAtTime() {} });
  const node = <T extends object>(extra: T) => ({ connect() {}, disconnect() {}, ...extra });
  const sources: string[] = [];
  let onState = () => {};
  const ctx = {
    currentTime: 0,
    state: 'suspended' as string,
    destination: {},
    addEventListener: (_: string, fn: () => void) => void (onState = fn),
    resume: vi.fn(async () => void (ctx.state = 'running')),
    decodeAudioData: async (b: ArrayBuffer) => ({ b }),
    createGain: () => node({ gain: param() }),
    createOscillator: () => (sources.push('osc'), node({ type: '', frequency: param(), start() {}, stop() {} })),
    createBufferSource: () => (sources.push('buffer'), node({ buffer: null, playbackRate: param(), start() {}, stop() {} })),
    setState(s: string) {
      ctx.state = s;
      onState();
    },
  };
  return { ctx, sources };
}
const later = <T>(ms: number, v: () => T) => new Promise<T>((r) => setTimeout(() => r(v()), ms));
const make = (ctx: ReturnType<typeof fakeContext>['ctx'], fetchBuffer: (url: string) => Promise<ArrayBuffer>) =>
  createAudioEngine({ contextFactory: () => ctx as unknown as BaseAudioContext, fetchBuffer });

describe('audio engine', () => {
  it('unlock resumes, loads the piano and becomes ready', async () => {
    const { ctx, sources } = fakeContext();
    const engine = make(ctx, async () => new ArrayBuffer(8));
    const states: string[] = [];
    engine.subscribe(() => states.push(engine.getState()));
    await engine.unlock();
    expect(ctx.resume).toHaveBeenCalled();
    expect(states).toEqual(['loading', 'ready']);
    expect(engine.pianoAvailable()).toBe(true);
    engine.playNow(60, 'piano');
    expect(sources).toEqual(['buffer']);
  });

  it('a failed sample leaves no partial piano: falls back to the synth', async () => {
    const { ctx, sources } = fakeContext();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    // One sample fails first; the others are still in flight when Promise.all rejects.
    const engine = make(ctx, (url) =>
      url.endsWith('/A0.mp3') ? Promise.reject(new Error('404')) : later(5, () => new ArrayBuffer(8)),
    );
    await engine.unlock();
    await later(20, () => {});
    expect(engine.getState()).toBe('ready');
    expect(engine.pianoAvailable()).toBe(false);
    engine.playNow(60, 'piano');
    expect(sources).toEqual(['osc']);
    expect(console.error).toHaveBeenCalled();
    vi.mocked(console.error).mockRestore();
  });

  it('a context suspended while loading ends interrupted, not ready', async () => {
    const { ctx } = fakeContext();
    const engine = make(ctx, () => later(5, () => new ArrayBuffer(8)));
    const done = engine.unlock();
    await later(1, () => {});
    expect(engine.getState()).toBe('loading');
    ctx.setState('interrupted');
    await done;
    expect(engine.getState()).toBe('interrupted');
  });

  it('unlock while interrupted stays interrupted if the context does not resume', async () => {
    const { ctx } = fakeContext();
    const engine = make(ctx, async () => new ArrayBuffer(8));
    await engine.unlock();
    ctx.setState('suspended');
    expect(engine.getState()).toBe('interrupted');
    ctx.resume.mockImplementation(async () => {}); // e.g. a phone call is still active
    await engine.unlock();
    expect(engine.getState()).toBe('interrupted');
    ctx.resume.mockImplementation(async () => void (ctx.state = 'running'));
    await engine.unlock();
    expect(engine.getState()).toBe('ready');
  });
});
