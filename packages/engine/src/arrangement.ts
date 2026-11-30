// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import type { NoteEvent } from './events';
import type { Timbre } from './exercises/degreeId';
import { createRng } from './rng';
import { degreeToMidi, triad, type Degree, type Key, type Roman } from './theory';

/** `pop`: straight 8ths; `ballad`: a half-time feel, the chord on 1 and 3. */
export type Style = 'pop' | 'ballad';
export interface ArrangementOptions {
  key: Key; progression: Roman[]; bpm: number; bars: number; style: Style;
  /** One degree a beat from the first bar, in the octave above home; cut at the last bar. */
  melody?: Degree[];
  seed: number; tonicMidi: number;
  /** Home's bass note; default `loopBassHome(tonicMidi)`. A key change passes the old one moved by the change, so the bass never wraps. */
  bassMidi?: number;
  timbres?: { bass?: Timbre; chords?: Timbre; melody?: Timbre };
}

const BEATS = 4;
// Levels picked so the chords sit 3–5 dB under the drums in every home a band has (harmony is the answer in several exercises) and a
// full mix peaks under the limiter's 0.8 knee; the render test holds both.
const VEL = { kick: 0.55, snare: 0.45, hat: 0.75, bass: 0.75, chords: 0.45, melody: 0.55 } as const;
const HIT = 0.05; // percussion ignores duration; kept short so nothing runs past the last bar
/**
 * The bass roots around home's (`loopBassHome`): each at its nearest place −7…+4 half steps from it, so IV, V, ♭VI, vi,
 * ♭VII and vii° sit below home and ii and iii above, in every key: ♭VI–♭VII–i climbs to home and IV–V steps up, never
 * wrapping.
 */
export const BASS_SPAN = [-7, 4] as const;
/**
 * Home's bass: the highest home at or below both an octave under home (`tonicMidi − 12`) and MIDI 54. Every root (+4 at
 * most) then sounds at or below `tonicMidi − 8`, under the chords (folded down to `tonicMidi − 5`); for homes in 52–75,
 * home's bass is 40–51 and the roots 33–55.
 */
export const loopBassHome = (tonicMidi: number) => tonicMidi - 12 * Math.max(1, Math.ceil((tonicMidi - 54) / 12));
const bassRoot = (root: number, tonicMidi: number, home: number) => {
  const up = (((root - tonicMidi) % 12) + 12) % 12;
  return home + (up > BASS_SPAN[1] ? up - 12 : up);
};

/**
 * A full-band loop: one chord a bar (the progression repeated or cut to `bars`), bass on the root placed from home (`BASS_SPAN`), the chord
 * in close voicing around home, drums, and an optional melody. Pop: kick on 1 and 3, snare on 2 and 4, hats on 8ths,
 * bass on 1 and the "and" of 2, the chord on every beat. Ballad: kick on 1, snare on 3, hats on quarters, the bass held,
 * the chord struck on 1 and 3 (a held piano or pluck chord fades about 7 dB under the drums). Pitched notes carry `part` and `timbre` (piano unless `timbres` says otherwise),
 * drums a `voice`, so one `play()` mixes it all. The seed only varies the hat velocities and a snare pickup into the
 * last bar's end. Sorted by time; nothing sounds past the last bar.
 */
export function arrangement(opts: ArrangementOptions): NoteEvent[] {
  const { key, progression, bpm, bars, style, melody = [], tonicMidi } = opts;
  const t = { bass: opts.timbres?.bass ?? 'piano', chords: opts.timbres?.chords ?? 'piano', melody: opts.timbres?.melody ?? 'piano' } as const;
  const rng = createRng(opts.seed);
  const beat = 60 / bpm, bar = BEATS * beat, pop = style === 'pop';
  const out: NoteEvent[] = [];
  const hit = (voice: 'kick' | 'snare' | 'hat', time: number, velocity: number) => out.push({ midi: 0, time, duration: HIT, velocity, voice });
  for (let b = 0; b < bars; b++) {
    const t0 = b * bar;
    // triad() is [root an octave below home, root, third, fifth]; the upper three fold into home − 5 … home + 7.
    const [low, ...upper] = triad(key, progression[b % progression.length]!, tonicMidi);
    const root = bassRoot(low!, tonicMidi, opts.bassMidi ?? loopBassHome(tonicMidi));
    const voicing = upper.map((m) => (m > tonicMidi + 7 ? m - 12 : m));
    const bass = pop ? [[0, 1.4], [1.5, 2.4]] : [[0, 3.9]];
    for (const [at, len] of bass) out.push({ midi: root, time: t0 + at! * beat, duration: len! * beat, velocity: VEL.bass, timbre: t.bass, part: 'bass' });
    const chords = pop ? [0, 1, 2, 3].map((at) => [at, 0.9]) : [[0, 1.9], [2, 1.9]];
    for (const [at, len] of chords)
      for (const midi of voicing) out.push({ midi, time: t0 + at! * beat, duration: len! * beat, velocity: VEL.chords, timbre: t.chords, part: 'chords' });
    for (const at of pop ? [0, 2] : [0]) hit('kick', t0 + at * beat, VEL.kick);
    for (const at of pop ? [1, 3] : [2]) hit('snare', t0 + at * beat, VEL.snare);
    for (let at = 0; at < BEATS; at += pop ? 0.5 : 1) hit('hat', t0 + at * beat, VEL.hat * (0.25 + 0.15 * rng.next()));
  }
  if (bars > 1 && rng.next() < 0.5) hit('snare', (bars * BEATS - 0.5) * beat, VEL.snare * 0.6); // a pickup on the last "and"
  melody.slice(0, bars * BEATS).forEach((d, i) =>
    out.push({ midi: degreeToMidi(key, d, tonicMidi + 12), time: i * beat, duration: 0.9 * beat, velocity: VEL.melody, timbre: t.melody, part: 'melody' }));
  return out.sort((a, b) => a.time - b.time);
}
