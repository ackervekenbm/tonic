// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import type { NoteEvent } from '../events';
import type { Timbre } from '../exercises/degreeId';
import type { PitchClass } from '../theory';
import { nearestSample, PIANO_MANIFEST } from './samples';

/** Unpitched voices for rhythm: `midi` is ignored and each hit has its own fixed length. Not a content timbre. */
export type Percussion = 'click' | 'kick' | 'snare' | 'hat';
export type EngineState = 'locked' | 'loading' | 'ready' | 'interrupted';
export interface AudioEngine {
  getState(): EngineState;
  subscribe(fn: () => void): () => void;
  unlock(): Promise<void>;
  /** `startsAt` (event time 0) and `endsAt` (after the release) are on the audio clock, see `currentTime()`. */
  play(events: NoteEvent[], timbre: Timbre | Percussion): { startsAt: number; endsAt: number; stop(): void };
  playNow(midi: number, timbre: Timbre): void;
  stopAll(): void;
  /** The audio clock (seconds), the time base of `endsAt`; 0 before the first unlock or play. */
  currentTime(): number;
  /** An input event's `timeStamp` (performance.now() ms) on the audio clock as heard, via getOutputTimestamp; else currentTime(). */
  audioTimeAt(eventTimeStamp: number): number;
  /** Seconds from a scheduled time to when it is heard (AudioContext.outputLatency), 0 when unknown. */
  outputLatency(): number;
  /** False until piano samples are decoded, or if loading failed; piano requests then use the synth. */
  pianoAvailable(): boolean;
  /** Routes a media element (a song) through the context, so it shares the unlock and the output. Once per element. */
  attachMedia(el: MediaElement): { gain(level: number): void; detach(): void };
  /**
   * A sustained root (octave 3) plus its fifth until `stop()` or `stopAll()`. `set` crossfades to another note
   * over 30 ms; `gain` (0–1) is the level, `setGain` ramps to a new one.
   */
  drone(pc: PitchClass, opts: { gain: number; timbre?: 'organ' | 'synth' }): Drone;
}
/** `stopped` turns true on `stop()` or `stopAll()`; a stopped drone ignores `set` and `setGain`. */
export interface Drone { set(pc: PitchClass): void; setGain(g: number): void; stop(): void; readonly stopped: boolean }
/** Structural, so the engine needs no DOM: an HTMLAudioElement fits. */
export type MediaElement = Parameters<AudioContext['createMediaElementSource']>[0];

const LEAD = 0.05; // scheduling headroom for play()
const RELEASE = 0.25;
const FADE = 0.03; // stop()/stopAll()
const PIANO_ATTACK = 0.005;
const SYNTH = { attack: 0.01, decay: 0.15, sustain: 0.6 };
const ORGAN_ATTACK = 0.01;
const ORGAN_RELEASE = 0.05;
const PLUCK = { from: 4000, to: 600, sweep: 0.3, decay: 0.6 };
const PLUCK_RELEASE = 0.05; // a note shorter than the decay is cut over this long
const CLICK = { hz: 1000, length: 0.03 };
const KICK = { from: 150, to: 50, length: 0.12 };
const SNARE = { hz: 1800, body: 180, length: 0.12 }; // noise through a bandpass, plus a sine body
const HAT = { hz: 7000, length: 0.04 }; // high-passed noise
const HIT_ATTACK = 0.002;
// Peak gain per unit velocity, set so a cadence measures about the same RMS on every timbre (the piano samples are
// quiet, sustained tones loud); the render test holds the spread.
const LEVEL = { piano: 0.8, synth: 0.137, organ: 0.102, pluck: 0.156 };
/** Seconds a playNow() note sounds (it has no note-off). */
export const NOW_DURATION = 0.6;
const DRONE_LEVEL = 0.25; // per note at gain 1, so root + fifth stay under 1

type Voice = { stop(): void };

// White noise, long enough for the snare; seeded so a render is the same every time.
function noiseBuffer(c: BaseAudioContext): AudioBuffer {
  const b = c.createBuffer(1, Math.ceil(c.sampleRate * SNARE.length), c.sampleRate);
  const x = b.getChannelData(0);
  let a = 1;
  for (let i = 0; i < x.length; i++) x[i] = ((a = (a * 16807) % 2147483647) / 2147483647) * 2 - 1;
  return b;
}

export function createAudioEngine(opts: {
  contextFactory: () => BaseAudioContext;
  fetchBuffer: (url: string) => Promise<ArrayBuffer>;
}): AudioEngine {
  let ctx: BaseAudioContext | null = null;
  let state: EngineState = 'locked';
  let loading: Promise<void> | null = null;
  const piano = new Map<string, AudioBuffer>();
  const listeners = new Set<() => void>();
  const voices = new Set<Voice>();
  let noise: AudioBuffer | null = null;
  let limiter: AudioNode | null = null;
  // Every play()/playNow() voice goes through one limiter, so a loud mix (a full band, or a loud piano sample) never clips.
  // The drone and attached media keep their own path to the destination.
  function master(c: BaseAudioContext): AudioNode {
    if (limiter) return limiter;
    const l = c.createDynamicsCompressor();
    l.threshold.value = -3;
    l.knee.value = 0;
    l.ratio.value = 20;
    l.attack.value = 0.002;
    l.release.value = 0.1;
    // The compressor adds makeup gain, (its full-range loss)^0.6: −(3 − 3/20)·0.6 dB undoes it, so quiet mixes keep their level.
    const trim = c.createGain();
    trim.gain.value = 10 ** (-((3 - 3 / 20) * 0.6) / 20);
    // The compressor overshoots on onsets, so a soft clipper after it keeps the output under 1: unchanged up to 0.8,
    // then bending to a cap of about 0.95 (inputs past 1 clamp to the curve’s end).
    const clip = c.createWaveShaper();
    clip.curve = Float32Array.from({ length: 4097 }, (_, i) => {
      const x = i / 2048 - 1, a = Math.abs(x);
      return Math.sign(x) * (a <= 0.8 ? a : 0.8 + 0.19 * Math.tanh((a - 0.8) / 0.19));
    });
    l.connect(trim);
    trim.connect(clip);
    clip.connect(c.destination);
    return (limiter = l);
  }

  const setState = (s: EngineState) => {
    if (s === state) return;
    state = s;
    listeners.forEach((fn) => fn());
  };

  function getCtx(): BaseAudioContext {
    if (ctx) return ctx;
    const c = opts.contextFactory();
    c.addEventListener('statechange', () => {
      const cs = c.state as string; // Safari adds 'interrupted'
      if (state === 'ready' && (cs === 'suspended' || cs === 'interrupted')) setState('interrupted');
      else if (state === 'interrupted' && cs === 'running') setState('ready');
    });
    return (ctx = c);
  }

  // A failed load retries quietly (30 s, 60 s, 120 s): a synth-only visit could never reach mastery,
  // which needs both timbres. Retries don't touch the state, so the sound gate stays open. Once they are used up,
  // `loading` is cleared and the next unlock() or note starts over.
  function loadPiano(c: BaseAudioContext, attempt = 0): Promise<void> {
    return Promise.all(
      PIANO_MANIFEST.samples.map(
        async ({ file }) => [file, await c.decodeAudioData(await opts.fetchBuffer(PIANO_MANIFEST.baseUrl + file))] as const,
      ),
    ).then(
      // All-or-nothing: the map is filled only once every sample decoded, so no note maps to a missing buffer.
      (decoded) => decoded.forEach(([file, buf]) => piano.set(file, buf)),
      (err) => {
        console.error('piano samples failed to load; using synth', err);
        if (attempt < 3) setTimeout(() => void loadPiano(c, attempt + 1), 30_000 * 2 ** attempt);
        else loading = null;
      },
    );
  }

  // Only the first load shows 'loading' and is waited for; a later round runs behind the synth.
  function ensurePiano(c: BaseAudioContext): Promise<void> | undefined {
    if (!loading) {
      if (state === 'locked') setState('loading');
      loading = loadPiano(c);
    }
    return state === 'loading' ? loading : undefined;
  }

  // Gain starts at 0 and moves only continuously, so no source starts or stops at a non-zero level. Every
  // segment has an explicit anchor: setTargetAtTime after a held value misrenders in node-web-audio-api 2.2.0.
  function voice(c: BaseAudioContext, midi: number, timbre: Timbre | Percussion, at: number, duration: number, velocity: number): Voice {
    const g = c.createGain();
    g.gain.value = 0;
    g.connect(master(c));
    const sample = timbre === 'piano' && piano.size ? nearestSample(PIANO_MANIFEST, midi) : null;
    const srcs: AudioScheduledSourceNode[] = [];
    const hz = 440 * 2 ** ((midi - 69) / 12);
    const rel = at + Math.max(duration, SYNTH.attack);
    let stopAt = rel + RELEASE;
    g.gain.setValueAtTime(0, at);
    if (sample) {
      const s = c.createBufferSource();
      s.buffer = piano.get(sample.file)!;
      s.playbackRate.value = sample.playbackRate;
      const peak = LEVEL.piano * velocity;
      g.gain.linearRampToValueAtTime(peak, at + PIANO_ATTACK);
      g.gain.setValueAtTime(peak, rel);
      srcs.push(s);
      s.connect(g);
    } else if (timbre === 'click' || timbre === 'kick') {
      const o = c.createOscillator();
      o.type = 'sine';
      const { length } = timbre === 'click' ? CLICK : KICK;
      if (timbre === 'click') o.frequency.value = CLICK.hz;
      else {
        o.frequency.setValueAtTime(KICK.from, at);
        o.frequency.exponentialRampToValueAtTime(KICK.to, at + length);
      }
      o.connect(g);
      srcs.push(o);
      g.gain.linearRampToValueAtTime((timbre === 'click' ? 0.5 : 0.8) * velocity, at + HIT_ATTACK);
      stopAt = at + length;
    } else if (timbre === 'snare' || timbre === 'hat') {
      const n = c.createBufferSource();
      n.buffer = noise ??= noiseBuffer(c);
      const f = c.createBiquadFilter();
      f.type = timbre === 'snare' ? 'bandpass' : 'highpass';
      f.frequency.value = timbre === 'snare' ? SNARE.hz : HAT.hz;
      n.connect(f);
      f.connect(g);
      srcs.push(n);
      if (timbre === 'snare') {
        const o = c.createOscillator();
        o.type = 'sine';
        o.frequency.value = SNARE.body;
        const bg = c.createGain();
        bg.gain.value = 0.4;
        o.connect(bg);
        bg.connect(g);
        srcs.push(o);
      }
      g.gain.linearRampToValueAtTime((timbre === 'snare' ? 0.6 : 0.4) * velocity, at + HIT_ATTACK);
      stopAt = at + (timbre === 'snare' ? SNARE.length : HAT.length);
    } else if (timbre === 'organ') {
      // Partials 1, 2, 3 at 1, 1/2, 1/4, their sum scaled to 1.
      const peak = LEVEL.organ * velocity;
      for (const [k, amp] of [[1, 1], [2, 0.5], [3, 0.25]] as const) {
        const o = c.createOscillator();
        o.type = 'sine';
        o.frequency.value = hz * k;
        const pg = c.createGain();
        pg.gain.value = amp / 1.75;
        o.connect(pg);
        pg.connect(g);
        srcs.push(o);
      }
      stopAt = rel + ORGAN_RELEASE;
      g.gain.linearRampToValueAtTime(peak, at + ORGAN_ATTACK);
      g.gain.setValueAtTime(peak, rel);
    } else if (timbre === 'pluck') {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = hz;
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(PLUCK.from, at);
      f.frequency.linearRampToValueAtTime(PLUCK.to, at + PLUCK.sweep);
      o.connect(f);
      f.connect(g);
      srcs.push(o);
      // Decays to 0 over PLUCK.decay whatever the note length; a shorter note just ends sooner.
      const peak = LEVEL.pluck * velocity;
      const end = Math.min(at + PLUCK.decay, rel + PLUCK_RELEASE);
      g.gain.linearRampToValueAtTime(peak, at + PIANO_ATTACK);
      g.gain.linearRampToValueAtTime(0, end);
      stopAt = end;
    } else {
      const o = c.createOscillator();
      o.type = 'triangle';
      o.frequency.value = hz;
      const peak = LEVEL.synth * velocity;
      g.gain.linearRampToValueAtTime(peak, at + SYNTH.attack);
      const tau = SYNTH.decay / 3;
      const sus = SYNTH.sustain * peak;
      g.gain.setTargetAtTime(sus, at + SYNTH.attack, tau);
      // Anchor at the level the decay has reached by note-off, so the release starts without a jump.
      g.gain.setValueAtTime(sus + (peak - sus) * Math.exp(-(rel - at - SYNTH.attack) / tau), rel);
      srcs.push(o);
      o.connect(g);
    }
    // Linear release from the anchor reaches exactly 0 when the sources stop.
    if (timbre !== 'pluck') g.gain.linearRampToValueAtTime(0, stopAt);
    for (const s of srcs) {
      s.start(at);
      s.stop(stopAt);
    }
    const v: Voice = {
      stop() {
        const now = c.currentTime;
        // Firefox has no cancelAndHoldAtTime: hold the current level by hand.
        if (g.gain.cancelAndHoldAtTime) g.gain.cancelAndHoldAtTime(now);
        else {
          const level = g.gain.value;
          g.gain.cancelScheduledValues(now);
          g.gain.setValueAtTime(level, now);
        }
        g.gain.linearRampToValueAtTime(0, now + FADE);
        srcs.forEach((s) => s.stop(now + FADE));
        voices.delete(v);
      },
    };
    srcs[0]!.onended = () => {
      voices.delete(v);
      g.disconnect();
    };
    voices.add(v);
    return v;
  }

  // Holds an AudioParam's current level, then ramps linearly to `to` over FADE (Firefox lacks cancelAndHoldAtTime).
  function rampTo(p: AudioParam, to: number, now: number) {
    if (p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(now);
    else {
      const level = p.value;
      p.cancelScheduledValues(now);
      p.setValueAtTime(level, now);
    }
    p.linearRampToValueAtTime(to, now + FADE);
  }

  return {
    getState: () => state,
    subscribe(fn) {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
    unlock() {
      // Everything up to resume() runs synchronously inside the user gesture (iOS requirement).
      const session = (globalThis.navigator as { audioSession?: { type: string } } | undefined)?.audioSession;
      if (session) session.type = 'playback';
      const c = getCtx();
      const resumed = (c as AudioContext).resume?.() ?? Promise.resolve();
      return resumed
        .then(() => ensurePiano(c))
        // The context may have been suspended/interrupted meanwhile (e.g. during loading).
        .then(() => setState(c.state === 'running' ? 'ready' : 'interrupted'));
    },
    play(events, timbre) {
      const c = getCtx();
      if (state !== 'locked') void ensurePiano(c);
      const t0 = c.currentTime + LEAD;
      const vs = events.map((e) => voice(c, e.midi, e.voice ?? e.timbre ?? timbre, t0 + e.time, e.duration, e.velocity));
      const endsAt = Math.max(t0, ...events.map((e) => t0 + e.time + e.duration)) + RELEASE;
      return { startsAt: t0, endsAt, stop: () => vs.forEach((v) => voices.has(v) && v.stop()) };
    },
    playNow(midi, timbre) {
      const c = getCtx();
      if (state !== 'locked') void ensurePiano(c);
      voice(c, midi, timbre, c.currentTime, NOW_DURATION, 0.8);
    },
    stopAll: () => [...voices].forEach((v) => v.stop()),
    currentTime: () => ctx?.currentTime ?? 0,
    audioTimeAt(eventTimeStamp) {
      const now = ctx?.currentTime ?? 0;
      // Fallback: the clock now, minus how long the event waited for its handler.
      const fallback = now - Math.max(0, performance.now() - eventTimeStamp) / 1000;
      const ts = (ctx as AudioContext | null)?.getOutputTimestamp?.();
      // Before running or right after a resume the timestamp can be zeros or stale.
      if (ts?.contextTime === undefined || !(ts.performanceTime! > 0)) return fallback;
      const t = ts.contextTime + (eventTimeStamp - ts.performanceTime!) / 1000;
      return Math.abs(t - now) > 1 ? fallback : t;
    },
    outputLatency: () => (ctx as AudioContext | null)?.outputLatency ?? 0,
    pianoAvailable: () => piano.size > 0,
    attachMedia(el) {
      const c = getCtx() as AudioContext;
      const src = c.createMediaElementSource(el);
      const g = c.createGain();
      src.connect(g);
      g.connect(c.destination);
      return {
        gain: (level) => g.gain.setValueAtTime(level, c.currentTime),
        detach() {
          src.disconnect();
          g.disconnect();
        },
      };
    },
    drone(pc, { gain, timbre = 'organ' }) {
      const c = getCtx();
      const out = c.createGain();
      out.gain.value = 0;
      out.connect(c.destination);
      out.gain.setValueAtTime(0, c.currentTime);
      out.gain.linearRampToValueAtTime(gain, c.currentTime + FADE);
      const partials = timbre === 'organ' ? ([[1, 1 / 1.75], [2, 0.5 / 1.75], [3, 0.25 / 1.75]] as const) : ([[1, 1]] as const);
      // One note pair (root + fifth) behind its own gain, faded in from 0 so it never starts with a click.
      const pair = (p: PitchClass) => {
        const g = c.createGain();
        g.gain.value = 0;
        g.connect(out);
        const now = c.currentTime;
        g.gain.setValueAtTime(0, now);
        g.gain.linearRampToValueAtTime(1, now + FADE);
        const oscs = [48 + p, 55 + p].flatMap((midi) =>
          partials.map(([k, amp]) => {
            const o = c.createOscillator();
            o.type = timbre === 'organ' ? 'sine' : 'triangle';
            o.frequency.value = 440 * 2 ** ((midi - 69) / 12) * k;
            const pg = c.createGain();
            pg.gain.value = amp * DRONE_LEVEL;
            o.connect(pg);
            pg.connect(g);
            o.start(now);
            return o;
          }),
        );
        return {
          fadeOut(now: number) {
            rampTo(g.gain, 0, now);
            oscs.forEach((o) => o.stop(now + FADE));
            oscs[0]!.onended = () => g.disconnect();
          },
        };
      };
      let current = pair(pc);
      let stopped = false;
      const v: Voice = {
        stop() {
          if (stopped) return;
          stopped = true;
          const now = c.currentTime;
          rampTo(out.gain, 0, now);
          current.fadeOut(now);
          voices.delete(v);
          setTimeout(() => out.disconnect(), 1000 * (FADE + 0.1));
        },
      };
      voices.add(v);
      return {
        set(p) {
          if (stopped) return;
          current.fadeOut(c.currentTime);
          current = pair(p);
        },
        setGain: (g) => void (stopped || rampTo(out.gain, g, c.currentTime)),
        stop: v.stop,
        get stopped() {
          return stopped;
        },
      };
    },
  };
}
