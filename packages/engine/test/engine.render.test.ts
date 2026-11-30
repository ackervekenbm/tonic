// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { arrangement } from '../src/arrangement';
import { modulationMaterial } from '../src/exercises/modulation';
import { createAudioEngine } from '../src/audio/engine';
import type { NoteEvent } from '../src/events';
import type { Timbre } from '../src/exercises/degreeId';
import { generate } from '../src/exercises/kinds';
import type { TapBeatQuestion } from '../src/exercises/tapBeat';
import { cadence, type PitchClass } from '../src/theory';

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

function render(play: (e: ReturnType<typeof createAudioEngine>, ctx: OfflineAudioContext) => void, seconds = 1) {
  const { OfflineAudioContext } = nwa as typeof import('node-web-audio-api');
  const ctx = new OfflineAudioContext(1, RATE * seconds, RATE) as unknown as globalThis.OfflineAudioContext;
  const engine = createAudioEngine({ contextFactory: () => ctx, fetchBuffer: () => Promise.reject(new Error('unused')) });
  play(engine, ctx);
  return ctx.startRendering().then((b) => b.getChannelData(0));
}

// A 2 s full-scale 440 Hz sine as a 16-bit WAV: a stand-in piano sample louder than any real one.
function fullScaleWav(): ArrayBuffer {
  const n = 2 * RATE, b = new DataView(new ArrayBuffer(44 + 2 * n));
  const str = (at: number, t: string) => [...t].forEach((ch, i) => b.setUint8(at + i, ch.charCodeAt(0)));
  str(0, 'RIFF'); b.setUint32(4, 36 + 2 * n, true); str(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true);
  b.setUint16(22, 1, true); b.setUint32(24, RATE, true); b.setUint32(28, 2 * RATE, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true);
  str(36, 'data'); b.setUint32(40, 2 * n, true);
  for (let i = 0; i < n; i++) b.setInt16(44 + 2 * i, Math.round(32767 * Math.sin((2 * Math.PI * 440 * i) / RATE)), true);
  return b.buffer;
}

// As render(), with the piano loaded through the engine's own loader (unlock), so piano events use samples.
async function renderPiano(events: Parameters<ReturnType<typeof createAudioEngine>['play']>[0], seconds: number) {
  const { OfflineAudioContext } = nwa as typeof import('node-web-audio-api');
  const ctx = new OfflineAudioContext(1, RATE * seconds, RATE) as unknown as globalThis.OfflineAudioContext;
  // An offline context's resume() waits for rendering; unlock only needs it to settle.
  Object.defineProperty(ctx, 'resume', { value: () => Promise.resolve() });
  const engine = createAudioEngine({ contextFactory: () => ctx, fetchBuffer: async () => fullScaleWav() });
  await engine.unlock();
  expect(engine.pianoAvailable()).toBe(true);
  engine.play(events, 'piano');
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

  it.each([['snare', 0.12], ['hat', 0.04]] as const)('%s renders audibly, under 1, and stops after its length', async (voice, length) => {
    const x = await render((e) => e.play([{ midi: 0, time: 0, duration: 0.5, velocity: 1 }], voice));
    expect(rms(x, 0.05, 0.05 + length)).toBeGreaterThan(0.02);
    expect(Math.max(...x.map(Math.abs))).toBeLessThan(1);
    expect(rms(x, 0.06 + length, 0.5)).toBeLessThan(0.001);
  });

  it.each(['pop', 'ballad'] as const)('a full %s arrangement mix (drums, bass, chords, melody) peaks under 1', async (style) => {
    const melody = ['1', '3', '5', '3', '4', '6', '4', '6'] as const;
    const events = arrangement({ key: { tonic: 7, mode: 'major' }, progression: ['I', 'IV', 'V', 'I'], bpm: 140, bars: 2, style, melody: [...melody], seed: 3, tonicMidi: 67 });
    const x = await render((e) => e.play(events, 'piano'), 4);
    expect(rms(x, 0.05, 3.4)).toBeGreaterThan(0.05);
    expect(Math.max(...x.map(Math.abs))).toBeLessThan(1); // about 0.8 on the synth fallback
  });

  it.each(['pop', 'ballad'] as const)('a full %s mix on full-scale piano samples peaks under 1 (the limiter)', async (style) => {
    const melody = ['1', '3', '5', '3', '4', '6', '4', '6'] as const;
    const events = arrangement({ key: { tonic: 7, mode: 'major' }, progression: ['I', 'IV', 'V', 'I'], bpm: 140, bars: 2, style, melody: [...melody], seed: 3, tonicMidi: 67 });
    const x = await renderPiano(events, 4);
    expect(rms(x, 0.05, 3.4)).toBeGreaterThan(0.05);
    expect(Math.max(...x.map(Math.abs))).toBeLessThan(1);
  });

  it('a modulation clip, with its four-note V7, peaks under 1 on full-scale piano samples', async () => {
    const events = modulationMaterial({ key: { tonic: 7, mode: 'major' }, tonicMidi: 55, bpm: 140, seed: 3, timbre: 'piano', params: { style: 'pop' } }, 'up-fourth');
    const x = await renderPiano(events, 15);
    expect(x.reduce((m, v) => Math.max(m, Math.abs(v)), 0)).toBeLessThan(1);
  });

  it('the limiter leaves a quiet note at its level: a synth note peaks at 0.137 × velocity', async () => {
    const x = await render((e) => e.play([{ midi: 69, time: 0, duration: 0.5, velocity: 1 }], 'synth'));
    expect(Math.abs(Math.max(...x.map(Math.abs)) - 0.137)).toBeLessThan(0.137 * 0.05); // within 5%
  });

  // On the real piano samples (apps/web/public/samples), as a learner hears them.
  const REAL = new URL('../../../apps/web/public/samples/piano/', import.meta.url);
  async function renderReal(events: NoteEvent[], timbre: Timbre, seconds: number) {
    const { OfflineAudioContext } = nwa as typeof import('node-web-audio-api');
    const ctx = new OfflineAudioContext(1, Math.ceil(RATE * seconds), RATE) as unknown as globalThis.OfflineAudioContext;
    Object.defineProperty(ctx, 'resume', { value: () => Promise.resolve() });
    const engine = createAudioEngine({
      contextFactory: () => ctx,
      fetchBuffer: async (url) => {
        const b = readFileSync(new URL(url.split('/').pop()!, REAL));
        return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
      },
    });
    await engine.unlock();
    engine.play(events, timbre);
    return ctx.startRendering().then((b) => b.getChannelData(0));
  }
  const dbfs = (x: Float32Array) => 20 * Math.log10(rms(x, 0, x.length / RATE));
  const peakOf = (x: Float32Array) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);

  it('every timbre plays a cadence at about the same loudness (within 2 dB RMS of each other)', async () => {
    const ev = cadence({ tonic: 0, mode: 'major' }, 60);
    const levels = await Promise.all((['piano', 'synth', 'organ', 'pluck'] as const).map(async (t) => dbfs(await renderReal(ev, t, 3.5))));
    expect(Math.max(...levels) - Math.min(...levels)).toBeLessThan(2);
  });

  // Homes a band has (52–75): E3, A3 and E♭4, low, middle and high.
  const bands = (['pop', 'ballad'] as const).flatMap((style) => (['piano', 'synth', 'organ', 'pluck'] as const).flatMap((t) => [52, 57, 63].map((home) => [style, t, home] as const)));
  it.each(bands)('a %s band on %s from home %i: chords within 6 dB of the drums, bass audible, the mix under the clipper knee', async (style, t, home) => {
    const melody = ['1', '3', '5', '3', '4', '6', '4', '6', '5', '2', '5', '2', '3', '2', '7', '1'] as const;
    const events = arrangement({ key: { tonic: (home % 12) as PitchClass, mode: 'major' }, progression: ['I', 'V', 'vi', 'IV'], bpm: 100, bars: 4, style, melody: [...melody], seed: 3, tonicMidi: home, timbres: { bass: t, chords: t, melody: t } });
    const part = (p: string) => renderReal(events.filter((e) => (p === 'drums' ? !!e.voice : e.part === p)), 'piano', 11);
    const [chords, bass, drums, full] = [dbfs(await part('chords')), dbfs(await part('bass')), dbfs(await part('drums')), await renderReal(events, 'piano', 11)];
    expect(drums - chords).toBeLessThan(6);
    expect(drums - bass).toBeLessThan(8);
    expect(peakOf(full)).toBeLessThan(0.8);
  });

  // The Aeolian close (minor-modes' band example, a ballad), as a learner hears it on piano, in its lowest and highest keys.
  it.each([52, 63])('the ballad Aeolian close (♭VI–♭VII–i) from home %i: chords within 6 dB of the drums', async (home) => {
    const events = arrangement({ key: { tonic: (home % 12) as PitchClass, mode: 'minor' }, progression: ['bVI', 'bVII', 'i', 'i'], bpm: 90, bars: 4, style: 'ballad', seed: 3, tonicMidi: home });
    const part = (p: string) => renderReal(events.filter((e) => (p === 'drums' ? !!e.voice : e.part === p)), 'piano', 12);
    expect(dbfs(await part('drums')) - dbfs(await part('chords'))).toBeLessThan(6);
  });

  it.each(['piano', 'pluck'] as const)('the tap-beat click groove on %s peaks under the clipper knee (kick and downbeat click meet on 1 and 3)', async (t) => {
    const q = generate({ id: 'tap', kind: 'tap-beat', params: { target: 'beat', bpm: [80, 110], bars: 9, timbres: [t], register: [48, 76] } }, 0) as TapBeatQuestion;
    const x = await renderReal(q.groove, q.timbre, Math.max(...q.groove.map((e) => e.time + e.duration)) + 1);
    expect(peakOf(x)).toBeLessThan(0.8);
  });

  it('a drone is audible under 1, on C3 + G3', async () => {
    const x = await render((e) => void e.drone(0, { gain: 1 }));
    expect(rms(x, 0.1, 0.9)).toBeGreaterThan(0.05);
    expect(Math.max(...x.map(Math.abs))).toBeLessThan(1);
    const [c3, g3, d4] = [130.81, 196, 293.66];
    expect(level(x, 0.1, 8192, c3)).toBeGreaterThan(0.02);
    expect(level(x, 0.1, 8192, g3)).toBeGreaterThan(0.02);
    expect(level(x, 0.1, 8192, d4)).toBeLessThan(0.005);
  });
});
