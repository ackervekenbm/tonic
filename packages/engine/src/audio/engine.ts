import type { NoteEvent } from '../events';
import type { Timbre } from '../exercises/degreeId';
import { nearestSample, PIANO_MANIFEST } from './samples';

/** Unpitched voices for rhythm: `midi` is ignored and each hit has its own fixed length. Not a content timbre. */
export type Percussion = 'click' | 'kick';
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
  /** Decodes a file at the device's rate (a song plays from this, never from the 11 kHz analysis copy). */
  loadBuffer(data: ArrayBuffer): Promise<AudioBuffer>;
  /** Plays a buffer from `offset` (s). `position()` is in buffer seconds, wrapping inside a loop. stopAll() stops it too. */
  playBuffer(buf: AudioBuffer, opts: PlayBufferOptions): { startsAt: number; position(): number; stop(): void };
}
export interface PlayBufferOptions {
  offset: number;
  loop?: { start: number; end: number };
  rate?: number;
  gain?: number;
}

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
const HIT_ATTACK = 0.002;
const NOW_DURATION = 0.6; // playNow() has no note-off

type Voice = { stop(): void };

/** Ramps a gain to 0 over FADE from its current level; returns the time the fade starts. */
function fadeOut(c: BaseAudioContext, g: GainNode): number {
  const now = c.currentTime;
  // Firefox has no cancelAndHoldAtTime: hold the current level by hand.
  if (g.gain.cancelAndHoldAtTime) g.gain.cancelAndHoldAtTime(now);
  else {
    const level = g.gain.value;
    g.gain.cancelScheduledValues(now);
    g.gain.setValueAtTime(level, now);
  }
  g.gain.linearRampToValueAtTime(0, now + FADE);
  return now;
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
  // which needs both timbres. Retries don't touch the state, so the sound gate stays open.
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
      },
    );
  }

  // Gain starts at 0 and moves only continuously, so no source starts or stops at a non-zero level. Every
  // segment has an explicit anchor: setTargetAtTime after a held value misrenders in node-web-audio-api 2.2.0.
  function voice(c: BaseAudioContext, midi: number, timbre: Timbre | Percussion, at: number, duration: number, velocity: number): Voice {
    const g = c.createGain();
    g.gain.value = 0;
    g.connect(c.destination);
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
      const peak = 0.6 * velocity;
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
    } else if (timbre === 'organ') {
      // Partials 1, 2, 3 at 1, 1/2, 1/4, scaled so the sum peaks like the synth.
      const peak = 0.3 * velocity;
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
      const peak = 0.22 * velocity;
      const end = Math.min(at + PLUCK.decay, rel + PLUCK_RELEASE);
      g.gain.linearRampToValueAtTime(peak, at + PIANO_ATTACK);
      g.gain.linearRampToValueAtTime(0, end);
      stopAt = end;
    } else {
      const o = c.createOscillator();
      o.type = 'triangle';
      o.frequency.value = hz;
      const peak = 0.3 * velocity;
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
        const now = fadeOut(c, g);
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
        .then(() => (loading ??= (setState('loading'), loadPiano(c))))
        // The context may have been suspended/interrupted meanwhile (e.g. during loading).
        .then(() => setState(c.state === 'running' ? 'ready' : 'interrupted'));
    },
    play(events, timbre) {
      const c = getCtx();
      const t0 = c.currentTime + LEAD;
      const vs = events.map((e) => voice(c, e.midi, e.voice ?? timbre, t0 + e.time, e.duration, e.velocity));
      const endsAt = Math.max(t0, ...events.map((e) => t0 + e.time + e.duration)) + RELEASE;
      return { startsAt: t0, endsAt, stop: () => vs.forEach((v) => voices.has(v) && v.stop()) };
    },
    playNow(midi, timbre) {
      const c = getCtx();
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
    loadBuffer: (data) => getCtx().decodeAudioData(data),
    playBuffer(buf, { offset, loop, rate = 1, gain = 1 }) {
      const c = getCtx();
      const t0 = c.currentTime + LEAD;
      const g = c.createGain();
      g.gain.value = 0;
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(gain, t0 + FADE); // fade in: starting mid-song never clicks
      g.connect(c.destination);
      const s = c.createBufferSource();
      s.buffer = buf;
      s.playbackRate.value = rate;
      if (loop) Object.assign(s, { loop: true, loopStart: loop.start, loopEnd: loop.end });
      s.connect(g);
      s.start(t0, offset);
      const v: Voice = {
        stop() {
          s.stop(fadeOut(c, g) + FADE);
          voices.delete(v);
        },
      };
      s.onended = () => {
        voices.delete(v);
        g.disconnect();
      };
      voices.add(v);
      return {
        startsAt: t0,
        position() {
          const p = offset + Math.max(0, c.currentTime - t0) * rate;
          if (loop && p >= loop.end) return loop.start + ((p - loop.start) % (loop.end - loop.start));
          return Math.min(p, buf.duration);
        },
        stop: () => voices.has(v) && v.stop(),
      };
    },
  };
}
