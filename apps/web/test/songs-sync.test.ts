// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { Blob as NodeBlob } from 'node:buffer';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getSong, listRemote, listSongs, putSong, renameSong, setRemote, updateSong } from '../src/songs/store';
import { removeFromAccount, pushSong, syncSongs, UNAUTHORIZED } from '../src/sync/songs';
import { fakeSongsServer } from './songs-fakes-server';

const blob = () => new NodeBlob([new Uint8Array([1])]) as unknown as Blob;
const FP = 'c'.repeat(64);
let seq = 0;
const device = () => `sync${++seq}`; // each "device" is its own IndexedDB; the fake server is shared
const add = (u: string, title = 'From the file', fp = FP) =>
  putSong(u, { fingerprint: fp, title, addedAt: 1, durationSec: 3, peaks: new Float32Array(2) }, blob());

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('songs sync', () => {
  it('sends only the title, the verified key and the change time, the fingerprint in the path (never the analysis or written notes)', async () => {
    const server = fakeSongsServer();
    const u = device();
    await add(u);
    await updateSong(u, FP, { verifiedKey: 'A:minor', key: { clear: true } as never, beats: [1, 2], bpm: 120, notes: ['1', '3'] });
    expect(await pushSong(u, FP)).toBe('ok');
    const put = server.calls.find((c) => c.method === 'PUT')!;
    expect(put.url).toBe(`/api/songs/${FP}`);
    expect(Object.keys(put.body!).sort()).toEqual(['title', 'updatedAt', 'verifiedKey']);
    expect(put.body).toMatchObject({ title: 'From the file', verifiedKey: 'A:minor' });
    expect(await pushSong(u, FP)).toBe('ok'); // nothing changed since: no second PUT
    expect(server.calls.filter((c) => c.method === 'PUT')).toHaveLength(1);
  });

  it('a newer local title is pushed', async () => {
    const server = fakeSongsServer();
    const u = device();
    await add(u);
    await pushSong(u, FP);
    await renameSong(u, FP, 'My title');
    await pushSong(u, FP);
    expect(server.rows.get(FP)!.title).toBe('My title');
  });

  it.each([
    ['title', (u: string) => renameSong(u, FP, 'Laptop title'), { title: 'Laptop title' }],
    ['verified key', (u: string) => updateSong(u, FP, { verifiedKey: 'A:minor' }), { verifiedKey: 'A:minor' }],
  ])('a %s changed on a device whose clock runs behind still wins over the copy it replaces', async (_, change, want) => {
    const server = fakeSongsServer();
    const [phone, laptop] = [device(), device()];
    await add(phone);
    await add(laptop);
    await renameSong(phone, FP, 'Phone title');
    await pushSong(phone, FP);
    await syncSongs(laptop);
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() - 3 * 60_000 });
    await change(laptop);
    await syncSongs(laptop);
    expect(server.rows.get(FP)).toMatchObject(want);
    expect(await getSong(laptop, FP)).toMatchObject(want);
    await syncSongs(phone);
    expect(await getSong(phone, FP)).toMatchObject(want);
  });

  it('offline, changes stay dirty and are pushed on the next sync', async () => {
    const server = fakeSongsServer();
    const u = device();
    await add(u);
    await renameSong(u, FP, 'Offline title');
    server.state.down = true;
    expect(await pushSong(u, FP)).toBe('offline');
    expect(await syncSongs(u)).toBe('offline');
    server.state.down = false;
    expect(await syncSongs(u)).toBe('ok');
    expect(server.rows.get(FP)).toMatchObject({ title: 'Offline title' });
  });

  it('one song the server rejects does not hold up the others or the pull', async () => {
    const server = fakeSongsServer();
    const u = device();
    const [bad, good] = ['1'.repeat(64), '2'.repeat(64)];
    await add(u, 'Bad', bad);
    await add(u, 'Good', good);
    server.rows.set('3'.repeat(64), { fingerprint: '3'.repeat(64), title: 'Elsewhere', verifiedKey: null, updatedAt: '2026-01-01T00:00:00.000Z' });
    const real = server.fetch.getMockImplementation()!;
    server.fetch.mockImplementation(async (url, init) => (url.endsWith(bad) ? new Response(null, { status: 400 }) : real(url, init)));
    expect(await syncSongs(u)).toBe('ok');
    expect(server.rows.get(good)).toMatchObject({ title: 'Good' });
    expect((await listRemote(u)).map((r) => r.title)).toEqual(['Elsewhere']);
    expect((await getSong(u, bad))?.syncedAt).toBeUndefined(); // still to push
  });

  it('a stamp the server pulled back is taken here too, so devices agree', async () => {
    const server = fakeSongsServer();
    const u = device();
    await add(u);
    await renameSong(u, FP, 'Fast clock');
    const real = server.fetch.getMockImplementation()!;
    server.fetch.mockImplementation(async (url, init) => {
      const res = await real(url, init);
      if (init?.method !== 'PUT') return res;
      server.rows.get(FP)!.updatedAt = '2026-01-01T00:00:00.000Z'; // as the server's clamp would
      return Response.json(server.rows.get(FP));
    });
    await pushSong(u, FP);
    expect(await getSong(u, FP)).toMatchObject({ title: 'Fast clock', updatedAt: '2026-01-01T00:00:00.000Z', syncedAt: '2026-01-01T00:00:00.000Z' });
  });

  it('a placeholder whose file is here is not listed', async () => {
    const server = fakeSongsServer();
    server.rows.set(FP, { fingerprint: FP, title: 'Both', verifiedKey: null, updatedAt: '2026-01-01T00:00:00.000Z' });
    const u = device();
    await syncSongs(u);
    await putSong(u, { fingerprint: FP, title: 'x', addedAt: 1, durationSec: 3, peaks: new Float32Array(2) }, blob());
    await setRemote(u, [server.rows.get(FP)!]); // a pull that raced the open
    expect(await listRemote(u)).toEqual([]);
  });

  it('a 401 asks the shell to sign out', async () => {
    const server = fakeSongsServer();
    const u = device();
    await add(u);
    server.state.status = 401;
    const signedOut = vi.fn();
    window.addEventListener(UNAUTHORIZED, signedOut);
    expect(await syncSongs(u)).toBe('unauthorized');
    window.removeEventListener(UNAUTHORIZED, signedOut);
    expect(signedOut).toHaveBeenCalledOnce();
  });

  it('the same file on two devices is one song: the newest change wins, a fresh copy never overwrites it (Review Focus 5)', async () => {
    fakeSongsServer();
    const [phone, laptop] = [device(), device()];
    await add(phone);
    await renameSong(phone, FP, 'Phone title');
    await updateSong(phone, FP, { verifiedKey: 'E:minor' });
    await syncSongs(phone);
    await add(laptop, 'Laptop file name'); // opened later, but never edited there
    await syncSongs(laptop);
    expect(await getSong(laptop, FP)).toMatchObject({ title: 'Phone title', verifiedKey: 'E:minor' });
    await new Promise((r) => setTimeout(r, 2));
    await renameSong(laptop, FP, 'Laptop title');
    await syncSongs(laptop);
    await syncSongs(phone);
    expect(await getSong(phone, FP)).toMatchObject({ title: 'Laptop title', verifiedKey: 'E:minor' });
    expect(await listSongs(phone)).toHaveLength(1);
  });

  it('a song only on the server is listed apart; opening its file takes its title and key', async () => {
    const server = fakeSongsServer();
    server.rows.set(FP, { fingerprint: FP, title: 'Elsewhere', verifiedKey: 'G:major', updatedAt: '2026-01-01T00:00:00.000Z' });
    const u = device();
    await syncSongs(u);
    expect(await listRemote(u)).toEqual([server.rows.get(FP)]);
    expect(await listSongs(u)).toEqual([]);
    expect(await add(u)).toMatchObject({ title: 'Elsewhere', verifiedKey: 'G:major' });
    expect(await listRemote(u)).toEqual([]);
    expect(await pushSong(u, FP)).toBe('ok');
    expect(server.calls.filter((c) => c.method === 'PUT')).toEqual([]); // already in step with the server
  });

  it('delete everywhere removes the server row; offline it throws', async () => {
    const server = fakeSongsServer();
    server.rows.set(FP, { fingerprint: FP, title: 'Gone', verifiedKey: null, updatedAt: '2026-01-01T00:00:00.000Z' });
    const u = device();
    await syncSongs(u);
    await removeFromAccount(u, FP);
    expect(server.rows.size).toBe(0);
    expect(await listRemote(u)).toEqual([]);
    server.state.down = true;
    await expect(removeFromAccount(u, FP)).rejects.toThrow();
  });
});
