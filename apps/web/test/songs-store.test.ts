// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { Blob as NodeBlob } from 'node:buffer';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { decodeSong, peaks, SongError } from '../src/songs/decode';
import { fingerprint } from '../src/songs/fingerprint';
import { deleteSong, getSongFile, listSongs, putSong, renameSong, type SongMeta } from '../src/songs/store';
import { stubDecoder } from './songs-fakes';

// jsdom's Blob doesn't survive IndexedDB's structured clone; Node's does, like a browser's.
const blob = (bytes: number[]) => new NodeBlob([new Uint8Array(bytes)]) as unknown as Blob;
let seq = 0;
const user = () => `u${++seq}`;
const meta = (fp: string, title = 'Song'): Omit<SongMeta, 'updatedAt'> => ({ fingerprint: fp, title, addedAt: 1, durationSec: 3, peaks: new Float32Array([-0.5, 0.5]) });

afterEach(() => vi.unstubAllGlobals());

describe('fingerprint', () => {
  it('is the SHA-256 hex of the bytes', async () => {
    expect(await fingerprint(blob([97, 98, 99]))).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
});

describe('songs store', () => {
  it('the same fingerprint twice keeps one record, the first', async () => {
    const u = user();
    await putSong(u, meta('fp', 'First'), blob([1]));
    expect((await putSong(u, meta('fp', 'Second'), blob([1]))).title).toBe('First');
    const songs = await listSongs(u);
    expect(songs.map((s) => s.title)).toEqual(['First']);
    expect(songs[0]).not.toHaveProperty('file');
    expect(Array.from(songs[0]!.peaks)).toEqual([-0.5, 0.5]); // cloned across realms, so compare the values
  });

  it("two users' stores are separate", async () => {
    const [a, b] = [user(), user()];
    await putSong(a, meta('fp'), blob([1]));
    expect(await listSongs(b)).toEqual([]);
    expect(await getSongFile(b, 'fp')).toBeNull();
  });

  it('rename trims and saves; delete removes the file', async () => {
    const u = user();
    await putSong(u, meta('fp'), blob([1, 2, 3]));
    await renameSong(u, 'fp', '  New name  ');
    expect((await listSongs(u))[0]!.title).toBe('New name');
    expect((await getSongFile(u, 'fp'))!.size).toBe(3);
    await deleteSong(u, 'fp');
    expect(await getSongFile(u, 'fp')).toBeNull();
    expect(await listSongs(u)).toEqual([]);
  });
});

describe('decodeSong', () => {
  const code = (p: Promise<unknown>) => p.then(() => 'ok', (e: unknown) => (e instanceof SongError ? e.code : e));

  it('a file over 50 MB is too-big without being read', async () => {
    const arrayBuffer = vi.fn();
    expect(await code(decodeSong({ size: 51 * 1024 * 1024, arrayBuffer } as unknown as Blob))).toBe('too-big');
    expect(arrayBuffer).not.toHaveBeenCalled();
  });

  it('601 s is too-long', async () => {
    stubDecoder({ duration: 601 });
    expect(await code(decodeSong(blob([1])))).toBe('too-long');
  });

  it('a file that does not decode is unreadable', async () => {
    stubDecoder({ fail: true });
    expect(await code(decodeSong(blob([1])))).toBe('unreadable');
  });

  it('decodes to mono at 11025 Hz', async () => {
    const made = stubDecoder({ duration: 2 });
    const out = await decodeSong(blob([1]));
    expect(out).toMatchObject({ sr: 11025, durationSec: 2 });
    expect(out.samples).toHaveLength(22050);
    expect(made.map((c) => [c.channels, c.sampleRate])).toEqual([[1, 11025], [1, 11025]]);
  });

  it('where 11025 Hz contexts are refused (older WebKit), decodes at 22050 and halves to 11025', async () => {
    const made = stubDecoder({ duration: 2, minRate: 22050 });
    const out = await decodeSong(blob([1]));
    expect(made.map((c) => c.sampleRate)).toEqual([22050, 22050]);
    expect(out).toMatchObject({ sr: 11025, durationSec: 2 });
    expect(out.samples).toHaveLength(22050);
    expect(out.samples[0]).toBeCloseTo((Math.sin(0) + Math.sin(0.1)) / 2);
  });
});

describe('peaks', () => {
  it('gives a min/max pair per column', () => {
    expect(peaks(new Float32Array([0.1, -0.4, 0.9, -0.2]), 2)).toEqual(new Float32Array([-0.4, 0.1, -0.2, 0.9]));
    expect(peaks(new Float32Array(0), 3)).toHaveLength(6);
  });
});
