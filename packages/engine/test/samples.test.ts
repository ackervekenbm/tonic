// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { describe, expect, it } from 'vitest';
import { nearestSample, PIANO_MANIFEST } from '../src/audio/samples';

describe('nearestSample', () => {
  it('maps exact sample notes at rate 1', () => {
    expect(nearestSample(PIANO_MANIFEST, 60)).toEqual({ file: 'C4.mp3', playbackRate: 1 });
  });
  it('pitches the nearest sample up or down', () => {
    expect(nearestSample(PIANO_MANIFEST, 61)).toEqual({ file: 'C4.mp3', playbackRate: 2 ** (1 / 12) });
    expect(nearestSample(PIANO_MANIFEST, 62)).toEqual({ file: 'Ds4.mp3', playbackRate: 2 ** (-1 / 12) });
  });
  it('covers A0..C8 every 3rd semitone', () => {
    const files = PIANO_MANIFEST.samples.map((s) => s.file);
    expect(files.slice(0, 4)).toEqual(['A0.mp3', 'C1.mp3', 'Ds1.mp3', 'Fs1.mp3']);
    expect(files.at(-1)).toBe('C8.mp3');
    expect(files).toHaveLength(30);
  });
  it('breaks ties toward the lower sample', () => {
    const m = { baseUrl: '', samples: [{ midi: 60, file: 'a' }, { midi: 62, file: 'b' }] };
    expect(nearestSample(m, 61).file).toBe('a');
  });
});
