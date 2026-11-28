import { describe, expect, it, vi } from 'vitest';
import { createAudioEngine } from '../src/audio/engine';

// Minimal BaseAudioContext stand-in: records which source types were created.
function fakeContext() {
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, setTargetAtTime() {}, exponentialRampToValueAtTime() {}, cancelAndHoldAtTime() {} });
  const node = <T extends object>(extra: T) => ({ connect() {}, disconnect() {}, ...extra });
  const sources: string[] = [];
  const filters: { type: string; frequency: { calls: string[] } }[] = [];
  let onState = () => {};
  const ctx = {
    currentTime: 0,
    state: 'suspended' as string,
    destination: {},
    addEventListener: (_: string, fn: () => void) => void (onState = fn),
    resume: vi.fn(async () => void (ctx.state = 'running')),
    decodeAudioData: async (b: ArrayBuffer) => ({ b }),
    createGain: () => node({ gain: param() }),
    filters,
    createBiquadFilter: () => { const f = { type: '', frequency: { value: 0, calls: [] as string[], setValueAtTime(v: number, t: number) { f.frequency.calls.push(`set ${v}@${t}`); }, linearRampToValueAtTime(v: number, t: number) { f.frequency.calls.push(`ramp ${v}@${t}`); } } }; const n = node(f); filters.push(n); return n; },
    createOscillator: () => (sources.push('osc'), node({ type: '', frequency: param(), start() {}, stop() {} })),
    createBufferSource: () => (sources.push('buffer'), node({ buffer: null, playbackRate: param(), start() {}, stop() {} })),
    setState(s: string) {
      ctx.state = s;
      onState();
    },
  };
  return { ctx, sources, filters };
}
const later = <T>(ms: number, v: () => T) => new Promise<T>((r) => setTimeout(() => r(v()), ms));
const make = (ctx: ReturnType<typeof fakeContext>['ctx'], fetchBuffer: (url: string) => Promise<ArrayBuffer>) =>
  createAudioEngine({ contextFactory: () => ctx as unknown as BaseAudioContext, fetchBuffer });

describe('audio engine', () => {
  it('click and kick are one sine each', () => {
    const { ctx, sources } = fakeContext();
    make(ctx, async () => new ArrayBuffer(8)).play([{ midi: 0, time: 0, duration: 0.03, velocity: 1 }], 'click');
    make(ctx, async () => new ArrayBuffer(8)).play([{ midi: 0, time: 0, duration: 0.12, velocity: 1 }], 'kick');
    expect(sources).toEqual(['osc', 'osc']);
  });

  it('an event\'s voice overrides the timbre: a groove mixes a click with organ in one play()', () => {
    const { ctx, sources } = fakeContext();
    make(ctx, async () => new ArrayBuffer(8)).play([{ midi: 0, time: 0, duration: 0.03, velocity: 1, voice: 'click' }, { midi: 60, time: 0, duration: 0.5, velocity: 1 }], 'organ');
    expect(sources).toEqual(['osc', 'osc', 'osc', 'osc']); // the click's sine, then three partials
  });

  it('audioTimeAt maps an event timestamp through getOutputTimestamp, else currentTime', () => {
    const { ctx } = fakeContext();
    const engine = make(ctx, async () => new ArrayBuffer(8));
    engine.playNow(60, 'synth'); // creates the context
    const now = vi.spyOn(performance, 'now').mockReturnValue(1020);
    ctx.currentTime = 2.2;
    expect(engine.audioTimeAt(1000)).toBeCloseTo(2.18); // currentTime less the 20 ms handler delay
    const ts = { contextTime: 2, performanceTime: 900 };
    Object.assign(ctx, { getOutputTimestamp: () => ts });
    expect(engine.audioTimeAt(1000)).toBeCloseTo(2.1);
    Object.assign(ts, { contextTime: 0, performanceTime: 0 }); // not running yet
    expect(engine.audioTimeAt(1000)).toBeCloseTo(2.18);
    Object.assign(ts, { contextTime: 9, performanceTime: 900 }); // more than 1 s off the clock
    expect(engine.audioTimeAt(1000)).toBeCloseTo(2.18);
    now.mockRestore();
  });

  it('organ plays three sine partials per note', () => {
    const { ctx, sources } = fakeContext();
    make(ctx, async () => new ArrayBuffer(8)).play([{ midi: 60, time: 0, duration: 0.5, velocity: 0.8 }, { midi: 64, time: 0, duration: 0.5, velocity: 0.8 }], 'organ');
    expect(sources).toEqual(Array(6).fill('osc'));
  });

  it('pluck lowpasses a sawtooth, sweeping 4000 to 600 Hz over 0.3 s', () => {
    const { ctx, sources, filters } = fakeContext();
    make(ctx, async () => new ArrayBuffer(8)).playNow(60, 'pluck');
    expect(sources).toEqual(['osc']);
    expect(filters[0]!.type).toBe('lowpass');
    expect(filters[0]!.frequency.calls).toEqual(['set 4000@0', 'ramp 600@0.3']);
  });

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

  it('retries failed piano samples in the background, without leaving ready', async () => {
    vi.useFakeTimers();
    const { ctx } = fakeContext();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let fail = true;
    const engine = make(ctx, async () => (fail ? Promise.reject(new Error('flaky')) : new ArrayBuffer(8)));
    await engine.unlock();
    expect(engine.getState()).toBe('ready');
    expect(engine.pianoAvailable()).toBe(false);
    fail = false;
    const states: string[] = [];
    engine.subscribe(() => states.push(engine.getState()));
    await vi.runAllTimersAsync();
    expect(engine.pianoAvailable()).toBe(true);
    expect(states).toEqual([]); // the gate never shows "loading" again
    vi.mocked(console.error).mockRestore();
    vi.useRealTimers();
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

// Records every automation call, so stopAll can be checked without rendering (OfflineAudioContext.suspend
// races in node-web-audio-api).
function recordingContext() {
  const gains: string[][] = [];
  const stops: number[][] = [];
  const param = (log: string[]) => ({
    value: 0,
    setValueAtTime: (v: number, t: number) => log.push(`set ${v}@${t}`),
    linearRampToValueAtTime: (v: number, t: number) => log.push(`ramp ${v}@${t}`),
    setTargetAtTime: (v: number, t: number) => log.push(`target ${v}@${t}`),
    cancelAndHoldAtTime: (t: number) => log.push(`hold@${t}`),
  });
  const source = () => {
    const s: number[] = [];
    stops.push(s);
    return { connect() {}, disconnect() {}, type: '', frequency: param([]), start() {}, stop: (t: number) => s.push(t) };
  };
  const ctx = {
    currentTime: 0,
    state: 'running',
    destination: {},
    addEventListener() {},
    createGain: () => {
      const log: string[] = [];
      gains.push(log);
      return { connect() {}, disconnect() {}, gain: param(log) };
    },
    createOscillator: source,
    createBiquadFilter: () => ({ connect() {}, disconnect() {}, type: '', frequency: param([]), Q: param([]) }),
  };
  return { ctx, gains, stops };
}

describe('audio engine stopAll', () => {
  it('without cancelAndHoldAtTime (Firefox) holds the current level by hand instead of throwing', () => {
    const { ctx, gains } = recordingContext();
    const create = ctx.createGain;
    ctx.createGain = () => {
      const g = create();
      const p = g.gain as unknown as Record<string, unknown>;
      delete p.cancelAndHoldAtTime;
      Object.defineProperty(p, 'value', { get: () => 0.2, set() {} }); // the level the envelope has reached
      p.cancelScheduledValues = (t: number) => gains.at(-1)!.push(`cancel@${t}`);
      return g;
    };
    const engine = createAudioEngine({ contextFactory: () => ctx as unknown as BaseAudioContext, fetchBuffer: () => Promise.reject(new Error('unused')) });
    engine.playNow(60, 'synth');
    ctx.currentTime = 0.25;
    expect(() => engine.stopAll()).not.toThrow();
    expect(gains[0]!.slice(-3)).toEqual(['cancel@0.25', 'set 0.2@0.25', 'ramp 0@0.28']);
  });

  it('stopAll fades every active voice to 0 within ~30 ms, then stops its source', () => {
    const { ctx, gains, stops } = recordingContext();
    const engine = createAudioEngine({ contextFactory: () => ctx as unknown as BaseAudioContext, fetchBuffer: () => Promise.reject(new Error('unused')) });
    engine.play([{ midi: 60, time: 0, duration: 0.9, velocity: 0.8 }, { midi: 64, time: 0, duration: 0.9, velocity: 0.8 }], 'synth');
    engine.playNow(67, 'synth');
    ctx.currentTime = 0.25; // exact in binary, so the expected times compare exactly
    engine.stopAll();
    expect(gains).toHaveLength(3);
    for (const [i, g] of gains.entries()) {
      expect(g.slice(-2)).toEqual(['hold@0.25', 'ramp 0@0.28']);
      expect(stops[i]!.at(-1)).toBe(0.28);
    }
    // Stopped voices are forgotten: a second stopAll touches nothing.
    engine.stopAll();
    expect(gains.every((g) => g.at(-1) === 'ramp 0@0.28')).toBe(true);
  });

  it.each(['organ', 'pluck'] as const)('stop() on a %s note fades it to 0 and stops every source', (timbre) => {
    const { ctx, gains, stops } = recordingContext();
    const engine = createAudioEngine({ contextFactory: () => ctx as unknown as BaseAudioContext, fetchBuffer: () => Promise.reject(new Error('unused')) });
    const { stop } = engine.play([{ midi: 60, time: 0, duration: 0.8, velocity: 1 }], timbre);
    ctx.currentTime = 0.25;
    stop();
    expect(gains.some((g) => g.slice(-2).join() === 'hold@0.25,ramp 0@0.28')).toBe(true);
    expect(stops.length).toBeGreaterThan(0);
    for (const s of stops) expect(s.at(-1)).toBe(0.28);
  });
});

describe('audio engine playBuffer', () => {
  const buf = { duration: 10 } as AudioBuffer;
  it('position() moves at the rate and wraps inside the loop [start, end)', () => {
    const { ctx } = fakeContext();
    const engine = make(ctx, async () => new ArrayBuffer(8));
    const h = engine.playBuffer(buf, { offset: 2, loop: { start: 2, end: 4 }, rate: 0.5 });
    expect(h.startsAt).toBeCloseTo(0.05);
    for (const [t, want] of [[0, 2], [1.05, 2.5], [4.05, 2], [5.05, 2.5], [7.95, 3.95]] as const) {
      ctx.currentTime = t;
      expect(h.position()).toBeCloseTo(want);
      expect(h.position()).toBeGreaterThanOrEqual(2);
      expect(h.position()).toBeLessThan(4);
    }
  });

  it('without a loop, position() stops at the end; stopAll stops it', () => {
    const { ctx } = fakeContext();
    const stop = vi.fn();
    const create = ctx.createBufferSource;
    ctx.createBufferSource = () => Object.assign(create(), { stop });
    const engine = make(ctx, async () => new ArrayBuffer(8));
    const h = engine.playBuffer(buf, { offset: 8 });
    ctx.currentTime = 1.05;
    expect(h.position()).toBeCloseTo(9);
    ctx.currentTime = 60;
    expect(h.position()).toBe(10);
    engine.stopAll();
    expect(stop).toHaveBeenCalledTimes(1);
    h.stop(); // already stopped: nothing more
    expect(stop).toHaveBeenCalledTimes(1);
  });
});
