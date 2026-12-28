// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { describe, expect, it, vi } from 'vitest';
import { createAudioEngine, type AudioEngine } from '../src/audio/engine';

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
    createDynamicsCompressor: () => node({ threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() }),
    createWaveShaper: () => node({ curve: null }),
    filters,
    createBiquadFilter: () => { const f = { type: '', frequency: { value: 0, calls: [] as string[], setValueAtTime(v: number, t: number) { f.frequency.calls.push(`set ${v}@${t}`); }, linearRampToValueAtTime(v: number, t: number) { f.frequency.calls.push(`ramp ${v}@${t}`); } } }; const n = node(f); filters.push(n); return n; },
    createOscillator: () => (sources.push('osc'), node({ type: '', frequency: param(), start() {}, stop() {} })),
    sampleRate: 22050,
    createBuffer: (_: number, length: number) => ({ getChannelData: () => new Float32Array(length) }),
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

  it('snare is noise through a bandpass plus a sine body, hat high-passed noise; an event timbre overrides the call\'s', () => {
    const { ctx, sources, filters } = fakeContext();
    make(ctx, async () => new ArrayBuffer(8)).play([
      { midi: 0, time: 0, duration: 0.1, velocity: 1, voice: 'snare' },
      { midi: 0, time: 0, duration: 0.1, velocity: 1, voice: 'hat' },
      { midi: 60, time: 0, duration: 0.5, velocity: 1, timbre: 'organ' },
    ], 'synth');
    expect(sources).toEqual(['buffer', 'osc', 'buffer', 'osc', 'osc', 'osc']);
    expect(filters.map((f) => [f.type, (f.frequency as unknown as { value: number }).value])).toEqual([['bandpass', 1800], ['highpass', 7000]]);
  });

  it('voices share one limiter (−3 dB, knee 0, ratio 20, 2 ms attack, 100 ms release); the drone keeps its own path', () => {
    const { ctx } = fakeContext();
    const made: Record<string, { value: number }>[] = [];
    const create = ctx.createDynamicsCompressor;
    ctx.createDynamicsCompressor = () => { const l = create(); made.push(l as never); return l; };
    const engine = make(ctx, async () => new ArrayBuffer(8));
    engine.drone(0, { gain: 0.5 });
    expect(made).toHaveLength(0);
    engine.play([{ midi: 60, time: 0, duration: 0.5, velocity: 1 }], 'synth');
    engine.playNow(64, 'synth');
    expect(made).toHaveLength(1);
    const l = made[0]!;
    expect([l.threshold!.value, l.knee!.value, l.ratio!.value, l.attack!.value, l.release!.value]).toEqual([-3, 0, 20, 0.002, 0.1]);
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

  it.each<[string, (e: AudioEngine) => unknown]>([
    ['unlock()', (e) => e.unlock()],
    ['play()', (e) => e.play([{ midi: 60, time: 0, duration: 0.5, velocity: 1 }], 'piano')],
    ['playNow()', (e) => e.playNow(60, 'piano')],
  ])('once the retries are used up, the next %s loads the piano again behind the synth', async (_, tap) => {
    vi.useFakeTimers();
    const { ctx } = fakeContext();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let fail = true;
    const fetchBuffer = vi.fn(async () => (fail ? Promise.reject(new Error('offline')) : new ArrayBuffer(8)));
    const engine = make(ctx, fetchBuffer);
    await engine.unlock();
    await vi.runAllTimersAsync();
    expect(fetchBuffer).toHaveBeenCalledTimes(4 * 30);
    expect(engine.pianoAvailable()).toBe(false);
    fail = false;
    const states: string[] = [];
    engine.subscribe(() => states.push(engine.getState()));
    await tap(engine);
    await vi.runAllTimersAsync();
    expect(engine.pianoAvailable()).toBe(true);
    expect(states).toEqual([]);
    vi.mocked(console.error).mockRestore();
    vi.useRealTimers();
  });

  it('a note before unlock() starts no load: only unlock() opens the sound gate', () => {
    const { ctx } = fakeContext();
    const fetchBuffer = vi.fn(async () => new ArrayBuffer(8));
    const engine = make(ctx, fetchBuffer);
    engine.playNow(60, 'piano');
    engine.play([{ midi: 60, time: 0, duration: 0.5, velocity: 1 }], 'piano');
    expect(engine.getState()).toBe('locked');
    expect(fetchBuffer).not.toHaveBeenCalled();
  });

  it('unlock() does not wait for a later round of loading', async () => {
    vi.useFakeTimers();
    const { ctx } = fakeContext();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let hang = false;
    const engine = make(ctx, () => (hang ? new Promise<ArrayBuffer>(() => {}) : Promise.reject(new Error('offline'))));
    await engine.unlock();
    await vi.runAllTimersAsync();
    hang = true;
    await engine.unlock();
    expect(engine.getState()).toBe('ready');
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
  let trim = false;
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
      if (trim) trim = false; // the limiter's output trim is not a voice: not recorded
      else gains.push(log);
      return { connect() {}, disconnect() {}, gain: param(log) };
    },
    createOscillator: source,
    createBiquadFilter: () => ({ connect() {}, disconnect() {}, type: '', frequency: param([]), Q: param([]) }),
    createDynamicsCompressor: () => ((trim = true), { connect() {}, threshold: param([]), knee: param([]), ratio: param([]), attack: param([]), release: param([]) }),
    createWaveShaper: () => ({ connect() {}, curve: null }),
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

describe('audio engine attachMedia', () => {
  it('routes the element through a gain to the output, and detach disconnects both', () => {
    const { ctx } = fakeContext();
    const links: string[] = [];
    const named = (name: string) => ({ connect: (to: { name?: string }) => links.push(`${name}->${to.name ?? 'out'}`), disconnect: () => links.push(`${name} off`) });
    const gain = { ...named('gain'), name: 'gain', gain: { setValueAtTime: vi.fn() } };
    const el = {};
    Object.assign(ctx, { createMediaElementSource: (e: unknown) => (expect(e).toBe(el), named('media')), createGain: () => gain });
    const link = make(ctx, async () => new ArrayBuffer(8)).attachMedia(el as HTMLMediaElement);
    link.gain(0.5);
    expect(gain.gain.setValueAtTime).toHaveBeenCalledWith(0.5, 0);
    link.detach();
    expect(links).toEqual(['media->gain', 'gain->out', 'media off', 'gain off']);
  });
});

describe('audio engine drone', () => {
  // Gains in creation order: out, then per pair its gain followed by six partial gains.
  function setup() {
    const rec = recordingContext();
    const freqs: number[] = [];
    const create = rec.ctx.createOscillator;
    rec.ctx.createOscillator = () => {
      const o = create();
      Object.defineProperty(o.frequency, 'value', { set: (v: number) => void freqs.push(v) });
      return o;
    };
    const engine = createAudioEngine({ contextFactory: () => rec.ctx as unknown as BaseAudioContext, fetchBuffer: () => Promise.reject(new Error('unused')) });
    const drone = engine.drone(0, { gain: 1 });
    return { ...rec, engine, drone, freqs };
  }
  const FADED = ['hold@0.25', 'ramp 0@0.28'];

  it('set() crossfades over 30 ms: the old pair ramps to 0, the new one up to 1, on G3 + D4', () => {
    const { ctx, gains, stops, drone, freqs } = setup();
    freqs.length = 0;
    ctx.currentTime = 0.25;
    drone.set(7);
    expect(gains[1]!.slice(-2)).toEqual(FADED);
    expect(stops.slice(0, 6).every((s) => s.at(-1) === 0.28)).toBe(true);
    expect(gains[8]!).toEqual(['set 0@0.25', 'ramp 1@0.28']);
    expect(freqs.filter((_, i) => i % 3 === 0).map((f) => Math.round(f * 100) / 100)).toEqual([196, 293.66]);
  });

  it.each([
    ['stop()', (d: ReturnType<typeof setup>) => d.drone.stop()],
    ['stopAll()', (d: ReturnType<typeof setup>) => d.engine.stopAll()],
  ] as const)('%s fades the drone to 0, stops its oscillators and marks it stopped', (_, end) => {
    const s = setup();
    s.ctx.currentTime = 0.25;
    end(s);
    expect(s.drone.stopped).toBe(true);
    expect(s.gains[0]!.slice(-2)).toEqual(FADED);
    expect(s.gains[1]!.slice(-2)).toEqual(FADED);
    expect(s.stops).toHaveLength(6);
    expect(s.stops.every((x) => x.at(-1) === 0.28)).toBe(true);
    s.drone.set(7); // ignored once stopped
    s.drone.setGain(0.5);
    expect(s.gains).toHaveLength(8);
    expect(s.gains[0]!.at(-1)).toBe('ramp 0@0.28');
  });

  it('setGain ramps the drone\'s gain to the new level over 30 ms', () => {
    const { ctx, gains, drone } = setup();
    ctx.currentTime = 0.25;
    drone.setGain(0.2);
    expect(gains[0]!.slice(-2)).toEqual(['hold@0.25', 'ramp 0.2@0.28']);
  });
});
