import { Blob as NodeBlob } from 'node:buffer';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getSong, listRemote, listSongs, putSong, renameSong, updateSong } from '../src/songs/store';
import { deleteEverywhere, pushSong, syncSongs, UNAUTHORIZED } from '../src/sync/songs';
import { fakeSongsServer } from './songs-fakes-server';

const blob = () => new NodeBlob([new Uint8Array([1])]) as unknown as Blob;
const FP = 'c'.repeat(64);
let seq = 0;
const device = () => `sync${++seq}`; // each "device" is its own IndexedDB; the fake server is shared
const add = (u: string, title = 'From the file', fp = FP) =>
  putSong(u, { fingerprint: fp, title, addedAt: 1, durationSec: 3, peaks: new Float32Array(2) }, blob());

afterEach(() => vi.unstubAllGlobals());

describe('songs sync', () => {
  it('sends only the title, the verified key and the change time, the fingerprint in the path', async () => {
    const server = fakeSongsServer();
    const u = device();
    await add(u);
    await updateSong(u, FP, { verifiedKey: 'A:minor', key: { clear: true } as never, beats: [1, 2], bpm: 120 });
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
    await deleteEverywhere(u, FP);
    expect(server.rows.size).toBe(0);
    expect(await listRemote(u)).toEqual([]);
    server.state.down = true;
    await expect(deleteEverywhere(u, FP)).rejects.toThrow();
  });
});
