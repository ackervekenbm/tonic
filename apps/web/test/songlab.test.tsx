// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { File as NodeFile } from 'node:buffer';
import { act, fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const detach = vi.hoisted(() => vi.fn());
const attachMedia = vi.hoisted(() => vi.fn(() => ({ gain() {}, detach })));
const droneHandle = vi.hoisted(() => ({ set: vi.fn(), setGain: vi.fn(), stop: vi.fn(), stopped: false }));
const drone = vi.hoisted(() => vi.fn(() => droneHandle));
const sound = vi.hoisted(() => ({ state: 'ready', unlock: vi.fn(async () => {}) }));
vi.mock('../src/lib/audio', () => ({
  audio: { attachMedia, drone, playNow: vi.fn(), stopAll: vi.fn(), unlock: sound.unlock },
  useAudioState: () => sound.state,
}));
const session = vi.hoisted(() => ({ id: 'u1' }));
const attempts = vi.hoisted(() => [] as unknown[]);
vi.mock('../src/components/Shell', () => ({ useAttemptLog: () => log }));
const log = vi.hoisted(() => ({ add: async (a: unknown) => void attempts.push(a), all: async () => attempts, subscribe: () => () => {} }));
vi.mock('../src/lib/auth', () => ({ useSession: () => ({ data: { user: { id: session.id } } }) }));
// The real store, except a test can make the next put or delete fail.
const fail = vi.hoisted(() => ({ put: null as Error | null, del: null as Error | null }));
vi.mock('../src/songs/store', async (orig) => {
  const real = await orig<typeof import('../src/songs/store')>();
  const once = (k: 'put' | 'del') => {
    const e = fail[k];
    fail[k] = null;
    if (e) throw e;
  };
  return {
    ...real,
    putSong: async (...a: Parameters<typeof real.putSong>) => (once('put'), real.putSong(...a)),
    deleteSong: async (...a: Parameters<typeof real.deleteSong>) => (once('del'), real.deleteSong(...a)),
  };
});

import { I18nProvider } from '@lingui/react';
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { i18n } from '../src/i18n';
import { Route as Song } from '../src/routes/song';
import { Route as SongLab } from '../src/routes/songlab';
import { useSongPlayer } from '../src/songs/useSongPlayer';
import { getSong, listSongs, putSong, updateSong } from '../src/songs/store';
import { fingerprint } from '../src/songs/fingerprint';
import { stubDecoder } from './songs-fakes';
import { fakeSongsServer } from './songs-fakes-server';

// jsdom's media elements can't play: play()/pause() flip `paused` and fire the events, like a browser.
const els: HTMLAudioElement[] = [];
const createObjectURL = vi.fn(() => 'blob:song');
const revokeObjectURL = vi.fn();
function fakeMedia() {
  els.length = 0;
  createObjectURL.mockClear();
  revokeObjectURL.mockClear();
  Object.assign(URL, { createObjectURL, revokeObjectURL });
  vi.stubGlobal('Audio', function () {
    const el = document.createElement('audio');
    const set = (paused: boolean) => (Object.defineProperty(el, 'paused', { value: paused, configurable: true }), el.dispatchEvent(new Event(paused ? 'pause' : 'play')));
    Object.defineProperty(el, 'paused', { value: true, configurable: true });
    let t = 0;
    Object.defineProperty(el, 'currentTime', { get: () => t, set: (v: number) => void (t = v) });
    el.play = vi.fn(async () => void set(false));
    el.pause = vi.fn(() => void (el.paused || set(true)));
    els.push(el);
    return el;
  });
}

// The analysis worker, by hand: tests read what was posted and reply as the worker would.
const workers: FakeWorker[] = [];
class FakeWorker {
  posted: { id: number; kind: string; samples: Float32Array; sr: number }[] = [];
  transfers: unknown[] = [];
  terminated = false;
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  constructor() {
    workers.push(this);
  }
  postMessage(m: FakeWorker['posted'][number], transfer: unknown[]) {
    this.posted.push(m);
    this.transfers.push(...transfer);
  }
  terminate() {
    this.terminated = true;
  }
  reply(data: unknown) {
    act(() => this.onmessage?.({ data }));
  }
}

const file = (name: string) => new NodeFile([new Uint8Array([1, 2, 3])], name) as unknown as File;
let seq = 0;

async function open(path: string) {
  vi.stubGlobal('scrollTo', vi.fn());
  const root = createRootRoute();
  const app = createRoute({ getParentRoute: () => root, id: '_app' });
  const r = (p: string, c: { options: { component?: unknown } }) => createRoute({ getParentRoute: () => app, path: p, component: c.options.component as never });
  const router = createRouter({
    routeTree: root.addChildren([app.addChildren([r('/song-lab', SongLab), r('/song-lab/$fingerprint', Song)])]),
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  render(
    <I18nProvider i18n={i18n}>
      <RouterProvider router={router as never} />
    </I18nProvider>,
  );
  await act(() => new Promise((r) => setTimeout(r, 50))); // the song list or record comes from IndexedDB
  return router;
}
const choose = async (f: File) => {
  await act(async () => void fireEvent.change(screen.getByLabelText('Open a song'), { target: { files: [f] } }));
  await act(() => new Promise((r) => setTimeout(r, 50)));
};

const KEY = {
  best: { tonic: 9, mode: 'minor', confidence: 0.6 },
  candidates: [{ tonic: 9, mode: 'minor', confidence: 0.6 }, { tonic: 0, mode: 'major', confidence: 0.3 }, { tonic: 4, mode: 'minor', confidence: 0.05 }],
  tuningCents: 0,
  timeline: [{ start: 0, end: 80, tonic: 9, mode: 'minor', confidence: 0.6 }, { start: 80, end: 200, tonic: 11, mode: 'minor', confidence: 0.5 }],
  clear: true,
} as const;
const meta = (fingerprint: string, title: string, addedAt = 1) => ({ fingerprint, title, addedAt, durationSec: 200, peaks: new Float32Array(1200) });

describe('song lab', () => {
  beforeEach(() => void (session.id = `u${++seq}`));
  afterEach(() => vi.unstubAllGlobals());

  it('says songs stay on the device and the limits; opening a file stores it and opens its page; the list has a row titled by its name', async () => {
    stubDecoder({ duration: 225 });
    fakeMedia();
    vi.stubGlobal('Worker', FakeWorker);
    const router = await open('/song-lab');
    expect(screen.getByText('Open a song you own. The audio stays on this device: only its title and a verified key sync to your other devices.')).toBeInTheDocument();
    expect(screen.getByText('MP3, M4A, WAV or FLAC, up to 50 MB and 10 minutes.')).toBeInTheDocument();
    await choose(file('My song.mp3'));
    const fp = await fingerprint(file('x'));
    await waitFor(() => expect(router.state.location.pathname).toBe(`/song-lab/${fp}`));
    expect(await screen.findByRole('textbox', { name: 'Title' })).toHaveValue('My song');
    expect(await listSongs(session.id)).toHaveLength(1);
    await act(() => router.navigate({ to: '/song-lab' }));
    expect(await screen.findByRole('link', { name: /My song\s*3:45/ })).toBeInTheDocument();
  });

  it('a file that is not audio says so, stores nothing and leaves no spinner (Review Focus 1)', async () => {
    stubDecoder({ fail: true });
    await open('/song-lab');
    await choose(file('notes.pdf.mp3'));
    expect(screen.getByRole('alert')).toHaveTextContent("Couldn't read this file. Try an MP3, M4A, WAV or FLAC.");
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    expect(screen.queryByRole('link')).toBeNull();
    expect(await listSongs(session.id)).toEqual([]);
  });

  it('a file already here is not decoded again and keeps its title', async () => {
    const made = stubDecoder();
    fakeMedia();
    vi.stubGlobal('Worker', FakeWorker);
    const fp = await fingerprint(file('x'));
    // Stored and analysed already, so neither the list nor the song page has a reason to decode it.
    await putSong(session.id, meta(fp, 'First'), file('First.mp3'));
    await updateSong(session.id, fp, { beats: [], bpm: 0, key: KEY as never });
    const router = await open('/song-lab');
    await choose(file('Second.mp3')); // the same bytes
    expect(await screen.findByRole('textbox', { name: 'Title' })).toHaveValue('First'); // its page, as stored
    expect(router.state.location.pathname).toBe(`/song-lab/${fp}`);
    expect(made).toHaveLength(0);
    expect((await listSongs(session.id)).map((s) => s.title)).toEqual(['First']);
  });

  it('a full device says so', async () => {
    stubDecoder();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    fail.put = new DOMException('full', 'QuotaExceededError');
    await open('/song-lab');
    await choose(file('Big.mp3'));
    expect(screen.getByRole('alert')).toHaveTextContent('Not enough space on this device for this song.');
    expect(await listSongs(session.id)).toEqual([]);
  });

  it('leaving while a song is still opening stores nothing', async () => {
    let finish = () => {};
    stubDecoder({ wait: new Promise<void>((r) => (finish = r)) });
    const router = await open('/song-lab');
    await choose(file('Slow.mp3'));
    expect(screen.getByRole('status')).toHaveTextContent('Reading the song…');
    await act(() => router.navigate({ to: '/song-lab/$fingerprint', params: { fingerprint: 'elsewhere' } }));
    finish();
    await act(() => new Promise((r) => setTimeout(r, 50)));
    expect(await listSongs(session.id)).toEqual([]);
  });

  it('Delete asks first, removes the song, then focuses the next row or Open a song; a failure says so', async () => {
    await putSong(session.id, meta('a', 'Older', 1), file('a'));
    await putSong(session.id, meta('b', 'Newer', 2), file('b'));
    await open('/song-lab');
    const confirm = vi.fn(() => false);
    vi.stubGlobal('confirm', confirm);
    fireEvent.click(screen.getByRole('button', { name: 'Delete Newer' }));
    expect(confirm).toHaveBeenCalledWith('Delete Newer from this device?');
    expect(screen.getByRole('link', { name: /Newer/ })).toBeInTheDocument();
    confirm.mockReturnValue(true);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    fail.del = new Error('blocked');
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Delete Newer' })));
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't delete this song. Try again.");
    fireEvent.click(screen.getByRole('button', { name: 'Delete Newer' }));
    await waitFor(() => expect(screen.queryByRole('link', { name: /Newer/ })).toBeNull());
    expect(screen.queryByRole('alert')).toBeNull();
    await waitFor(() => expect(screen.getByRole('link', { name: /Older/ })).toHaveFocus());
    fireEvent.click(screen.getByRole('button', { name: 'Delete Older' }));
    await waitFor(() => expect(screen.getByLabelText('Open a song')).toHaveFocus());
    expect(await listSongs(session.id)).toEqual([]);
  });

  it('a song from another device shows as one to open here; opening its file links it up with its title and key', async () => {
    stubDecoder({ duration: 225 });
    const fp = await fingerprint(file('x'));
    const server = fakeSongsServer();
    server.rows.set(fp, { fingerprint: fp, title: 'From my phone', verifiedKey: 'A:minor', updatedAt: '2026-01-01T00:00:00.000Z' });
    const router = await open('/song-lab');
    const row = screen.getByText('From my phone').closest('li')!;
    expect(row).toHaveTextContent('Saved in your account: open the file here to use it');
    expect(within(row).getByText('Key verified')).toBeInTheDocument();
    expect(row).not.toHaveTextContent('A minor'); // the key itself would give an answer away
    expect(within(row).queryByRole('link')).toBeNull();
    fakeMedia();
    vi.stubGlobal('Worker', FakeWorker);
    await choose(file('track01.mp3'));
    expect(await screen.findByRole('textbox', { name: 'Title' })).toHaveValue('From my phone');
    await act(() => router.navigate({ to: '/song-lab' }));
    expect(await screen.findByRole('link', { name: /From my phone\s*3:45\s*Key verified/ })).toBeInTheDocument();
    expect(screen.queryByText('Saved in your account: open the file here to use it')).toBeNull();
    expect(await getSong(session.id, fp)).toMatchObject({ verifiedKey: 'A:minor' });
  });

  it('Delete from this device first sends a change not yet pushed', async () => {
    const fp = 'f'.repeat(64);
    await putSong(session.id, meta(fp, 'Unsent'), file('a'));
    const server = fakeSongsServer();
    server.state.down = true; // so opening the Song lab can't push it
    await open('/song-lab');
    server.state.down = false;
    vi.stubGlobal('confirm', vi.fn(() => true));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Delete Unsent' })));
    await waitFor(() => expect(screen.queryByRole('link', { name: /Unsent/ })).toBeNull());
    expect(server.rows.get(fp)).toMatchObject({ title: 'Unsent' });
  });

  it('changes made here are pushed when the Song lab opens', async () => {
    const server = fakeSongsServer();
    await putSong(session.id, meta('d'.repeat(64), 'Offline add'), file('a'));
    await open('/song-lab');
    await waitFor(() => expect(server.rows.get('d'.repeat(64))).toMatchObject({ title: 'Offline add' }));
  });

  it('Forget this song asks, then deletes it from the server; offline it says so', async () => {
    const fp = 'e'.repeat(64);
    const server = fakeSongsServer();
    server.rows.set(fp, { fingerprint: fp, title: 'Old', verifiedKey: null, updatedAt: '2026-01-01T00:00:00.000Z' });
    await open('/song-lab');
    vi.stubGlobal('confirm', vi.fn(() => true));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    server.state.down = true;
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Forget this song: Old' })));
    expect(confirm).toHaveBeenCalledWith("Remove Old's title and verified key from your account? Devices that have the file keep their own copy.");
    expect(screen.getByRole('alert')).toHaveTextContent("Couldn't reach Tonic to forget this song.");
    server.state.down = false;
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Forget this song: Old' })));
    await waitFor(() => expect(screen.queryByText('Old')).toBeNull());
    expect(server.rows.size).toBe(0);
  });
});

describe('song page', () => {
  beforeEach(async () => {
    session.id = `u${++seq}`;
    stubDecoder({ duration: 2 });
    fakeMedia();
    detach.mockClear();
    workers.length = 0;
    vi.stubGlobal('Worker', FakeWorker);
    await putSong(session.id, meta('fp', 'Tune'), file('a'));
  });
  afterEach(() => vi.unstubAllGlobals());
  const play = () => act(async () => fireEvent.click(screen.getByRole('button', { name: 'Play' })));

  it('has no sound pills: Play works while sound is locked, and any tap or key on the page unlocks it (m5)', async () => {
    sound.state = 'locked';
    sound.unlock.mockClear();
    try {
      await open('/song-lab/fp');
      expect(screen.queryByText(/enable sound/i)).toBeNull();
      await play();
      expect(els.at(-1)!.play).toHaveBeenCalled();
      expect(sound.unlock).toHaveBeenCalled();
      sound.unlock.mockClear();
      fireEvent.keyDown(document.body, { key: '3' });
      expect(sound.unlock).toHaveBeenCalled();
    } finally {
      sound.state = 'ready';
    }
  });

  it('streams the stored file through the engine; leaving mid-play pauses, detaches and frees it (Review Focus 4)', async () => {
    const router = await open('/song-lab/fp');
    const el = els.at(-1)!;
    expect(attachMedia).toHaveBeenLastCalledWith(el);
    expect(el.src).toBe('blob:song');
    await play();
    expect(el.play).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument();
    revokeObjectURL.mockClear(); // the length check freed its own
    await act(() => router.navigate({ to: '/song-lab' }));
    expect(el.pause).toHaveBeenCalled();
    expect(el.paused).toBe(true);
    expect(detach).toHaveBeenCalled();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:song');
  });

  it('a file that cannot play shows an alert and disables Play, in Find notes too', async () => {
    await putSong(session.id, { ...meta('keyed', 'Keyed'), verifiedKey: 'C:major' }, file('b'));
    await open('/song-lab/keyed');
    expect(screen.getByRole('button', { name: 'Play the song' })).toBeEnabled();
    act(() => void els.at(-1)!.dispatchEvent(new Event('error')));
    expect(screen.getByRole('alert')).toHaveTextContent("Couldn't read this file.");
    expect(screen.getByRole('button', { name: 'Play' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Play the song' })).toBeDisabled();
  });

  it('Space plays and pauses, but not while typing the title, on a button, or on key repeat; Enter saves the title', async () => {
    await open('/song-lab/fp');
    const el = els.at(-1)!;
    const title = screen.getByRole('textbox', { name: 'Title' });
    title.focus();
    fireEvent.keyDown(title, { key: ' ', code: 'Space' });
    fireEvent.keyDown(screen.getByRole('button', { name: 'Play' }), { key: ' ', code: 'Space' });
    fireEvent.keyDown(document.body, { key: ' ', code: 'Space', repeat: true });
    expect(el.play).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { level: 1 })).toHaveClass('sr-only');
    fireEvent.change(title, { target: { value: '  Better  ' } });
    fireEvent.keyDown(title, { key: 'Enter' });
    await act(async () => {});
    expect((await listSongs(session.id))[0]!.title).toBe('Better');
    expect(screen.getByRole('heading', { level: 1, name: 'Better' })).toBeInTheDocument();
    await act(async () => void fireEvent.keyDown(document.body, { key: ' ', code: 'Space' }));
    expect(el.play).toHaveBeenCalledTimes(1);
    await act(async () => void fireEvent.keyDown(document.body, { key: ' ', code: 'Space' }));
    expect(el.pause).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument();
  });

  it('Remove from your account asks, deletes the server row and the file here, and goes back to the list', async () => {
    const server = fakeSongsServer();
    server.rows.set('fp', { fingerprint: 'fp', title: 'Tune', verifiedKey: null, updatedAt: '2026-01-01T00:00:00.000Z' });
    const router = await open('/song-lab/fp');
    vi.stubGlobal('confirm', vi.fn(() => true));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Remove from your account' })));
    expect(confirm).toHaveBeenCalledWith("Remove Tune's title and verified key from your account, and the file from this device? Devices that have the file keep their own copy.");
    await waitFor(() => expect(router.state.location.pathname).toBe('/song-lab'));
    // The list page syncs (GET) after the navigation, so look for the DELETE among the calls.
    expect(server.calls).toContainEqual(expect.objectContaining({ method: 'DELETE', url: '/api/songs/fp' }));
    expect(await getSong(session.id, 'fp')).toBeNull();
  });

  it('a renamed title is pushed to the server', async () => {
    const server = fakeSongsServer();
    await open('/song-lab/fp');
    const title = screen.getByRole('textbox', { name: 'Title' });
    fireEvent.change(title, { target: { value: 'Renamed' } });
    fireEvent.blur(title);
    await waitFor(() => expect(server.calls.at(-1)).toMatchObject({ method: 'PUT', url: '/api/songs/fp', body: { title: 'Renamed' } }));
  });

  it('a title being typed is saved on leaving the page', async () => {
    const router = await open('/song-lab/fp');
    fireEvent.change(screen.getByRole('textbox', { name: 'Title' }), { target: { value: 'Unsaved' } });
    await act(() => router.navigate({ to: '/song-lab' }));
    await waitFor(async () => expect((await listSongs(session.id))[0]!.title).toBe('Unsaved'));
  });

  it('the waveform is a slider: arrows seek 5 s, pages 30 s, and the readout follows', async () => {
    await open('/song-lab/fp');
    const el = els.at(-1)!;
    const slider = screen.getByRole('slider', { name: 'Waveform' });
    fireEvent.keyDown(slider, { key: 'ArrowRight' });
    fireEvent.keyDown(slider, { key: 'ArrowRight' });
    expect(slider).toHaveAttribute('aria-valuenow', '10');
    expect(el.currentTime).toBe(10);
    expect(screen.getByText('0:10 / 3:20')).toBeInTheDocument();
    fireEvent.keyDown(slider, { key: 'ArrowLeft' });
    expect(slider).toHaveAttribute('aria-valuenow', '5');
    fireEvent.keyDown(slider, { key: 'PageUp' });
    expect(el.currentTime).toBe(35);
    fireEvent.keyDown(slider, { key: 'PageDown' });
    fireEvent.keyDown(slider, { key: 'PageDown' });
    expect(el.currentTime).toBe(0);
    fireEvent.keyDown(slider, { key: 'End' });
    expect(el.currentTime).toBe(200);
  });
});

describe('song tools', () => {
  const BEATS = Array.from({ length: 300 }, (_, i) => i * 0.6); // 100 bpm
  const frames: FrameRequestCallback[] = [];
  beforeEach(async () => {
    session.id = `u${++seq}`;
    stubDecoder({ duration: 2 });
    fakeMedia();
    workers.length = 0;
    vi.stubGlobal('Worker', FakeWorker);
    frames.length = 0;
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb));
    vi.stubGlobal('cancelAnimationFrame', () => {});
    drone.mockClear();
    [droneHandle.set, droneHandle.setGain, droneHandle.stop].forEach((f) => f.mockClear());
    droneHandle.stopped = false;
    localStorage.clear();
  });
  afterEach(() => vi.unstubAllGlobals());
  const tick = (at: number) => {
    els.at(-1)!.currentTime = at;
    act(() => frames.shift()!(0));
    return els.at(-1)!.currentTime;
  };

  it('finds the beats in the worker, ignores a stale reply, keeps them on the record, and a second visit asks no worker', async () => {
    await putSong(session.id, meta('fp', 'Tune'), file('a'));
    const router = await open('/song-lab/fp');
    expect(screen.getByText('Finding the beat…')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Snap to beats' })).toBeDisabled();
    const w = workers.at(-1)!;
    // One request finds both from one copy of the decoded song: the beats first, then the key.
    expect(w.posted).toHaveLength(1);
    const req = w.posted[0]!;
    expect(req).toMatchObject({ kind: 'both', sr: 11025 });
    expect(w.transfers).toEqual([req.samples.buffer]);
    w.reply({ id: req.id - 1, result: { beats: { bpm: 60, beats: [1, 2] } } }); // an older request's answer
    expect(screen.getByText('Finding the beat…')).toBeInTheDocument();
    w.reply({ id: req.id, result: { beats: { bpm: 100, beats: BEATS } } });
    expect(screen.queryByText('Finding the beat…')).toBeNull();
    expect(screen.getByRole('checkbox', { name: 'Snap to beats' })).toBeChecked();
    expect(w.terminated).toBe(false); // the key is still being found
    w.reply({ id: req.id, result: { key: KEY } });
    expect(w.terminated).toBe(true);
    await waitFor(async () => expect((await getSong(session.id, 'fp'))?.bpm).toBe(100));
    await waitFor(async () => expect((await getSong(session.id, 'fp'))?.key).toEqual(KEY));
    await act(() => router.navigate({ to: '/song-lab' }));
    await act(() => router.navigate({ to: '/song-lab/$fingerprint', params: { fingerprint: 'fp' } }));
    await act(() => new Promise((r) => setTimeout(r, 50)));
    expect(screen.getByRole('checkbox', { name: 'Snap to beats' })).toBeChecked();
    expect(workers).toHaveLength(1);
  });

  it('leaving mid-analysis terminates the worker and applies nothing (Review Focus 4)', async () => {
    await putSong(session.id, meta('fp', 'Tune'), file('a'));
    const router = await open('/song-lab/fp');
    const w = workers.at(-1)!;
    await act(() => router.navigate({ to: '/song-lab' }));
    expect(w.terminated).toBe(true);
    w.reply({ id: w.posted[0]!.id, result: { beats: { bpm: 100, beats: BEATS } } });
    w.reply({ id: w.posted[0]!.id, result: { key: KEY } });
    await act(() => new Promise((r) => setTimeout(r, 20)));
    expect((await getSong(session.id, 'fp'))?.beats).toBeUndefined();
    expect((await getSong(session.id, 'fp'))?.key).toBeUndefined();
  });

  it('finds the key in the worker, holds it back until Check, keeps it on the record, and a revisit asks no worker', async () => {
    await putSong(session.id, { ...meta('fp', 'Tune'), beats: BEATS, bpm: 100 }, file('a'));
    const router = await open('/song-lab/fp');
    const w = workers.at(-1)!;
    expect(w.posted.map((p) => p.kind)).toEqual(['key']); // beats are cached
    w.reply({ id: w.posted[0]!.id - 1, result: { key: { ...KEY, candidates: [{ tonic: 2, mode: 'major', confidence: 0.9 }] } } }); // stale
    w.reply({ id: w.posted[0]!.id, progress: 0.5 });
    w.reply({ id: w.posted[0]!.id, result: { key: KEY } });
    expect(w.terminated).toBe(true);
    expect(screen.queryByText(/Likely/)).toBeNull();
    fireEvent.pointerDown(screen.getByRole('button', { name: 'A4' }), { button: 0 });
    fireEvent.click(screen.getByRole('button', { name: 'Minor' }));
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(screen.getByText('Likely A minor; could be C major, its relative major: same notes, different home.')).toBeInTheDocument();
    await waitFor(async () => expect((await getSong(session.id, 'fp'))?.key).toEqual(KEY));
    await act(() => router.navigate({ to: '/song-lab' }));
    await act(() => router.navigate({ to: '/song-lab/$fingerprint', params: { fingerprint: 'fp' } }));
    await act(() => new Promise((r) => setTimeout(r, 50)));
    expect(workers).toHaveLength(1);
  });

  it('opening another song mid-analysis drops the first one\'s key (Review Focus 4)', async () => {
    await putSong(session.id, { ...meta('fp', 'Tune'), beats: BEATS, bpm: 100 }, file('a'));
    await putSong(session.id, { ...meta('fp2', 'Other'), beats: BEATS, bpm: 100 }, file('b'));
    const router = await open('/song-lab/fp');
    const first = workers.at(-1)!;
    await act(() => router.navigate({ to: '/song-lab/$fingerprint', params: { fingerprint: 'fp2' } }));
    await act(() => new Promise((r) => setTimeout(r, 50)));
    expect(first.terminated).toBe(true);
    first.reply({ id: first.posted[0]!.id, result: { key: KEY } });
    await act(() => new Promise((r) => setTimeout(r, 20)));
    fireEvent.pointerDown(screen.getByRole('button', { name: 'A4' }), { button: 0 });
    fireEvent.click(screen.getByRole('button', { name: 'Minor' }));
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(screen.getByText('Still listening to the song…')).toBeInTheDocument();
    expect((await getSong(session.id, 'fp'))?.key).toBeUndefined();
    expect((await getSong(session.id, 'fp2'))?.key).toBeUndefined();
  });

  it('picking home moves a drone that is on, and the list shows a verified key', async () => {
    await putSong(session.id, { ...meta('fp', 'Tune'), beats: BEATS, bpm: 100, key: structuredClone(KEY) as never, verifiedKey: 'A:minor' }, file('a'));
    const router = await open('/song-lab/fp');
    fireEvent.pointerDown(screen.getByRole('button', { name: 'A4' }), { button: 0 });
    expect(drone).not.toHaveBeenCalled(); // off: only a click on the drone starts it
    fireEvent.click(screen.getByRole('button', { name: 'Drone' }));
    expect(drone).toHaveBeenLastCalledWith(9, { gain: 0.4 });
    fireEvent.pointerDown(screen.getByRole('button', { name: 'G3' }), { button: 0 });
    fireEvent.pointerDown(screen.getByRole('button', { name: 'A4' }), { button: 0 }); // the same home again
    expect(droneHandle.set).toHaveBeenLastCalledWith(9);
    await act(() => router.navigate({ to: '/song-lab' }));
    await act(() => new Promise((r) => setTimeout(r, 50)));
    expect(screen.getByRole('link', { name: /Tune/ })).toHaveTextContent('Key verified');
    expect(screen.getByRole('link', { name: /Tune/ })).not.toHaveTextContent('A minor');
  });

  it('Set A and Set B snap to the nearest beat, the handles step a beat, and the loop wraps there; unsnapped they keep the time', async () => {
    await putSong(session.id, { ...meta('fp', 'Tune'), beats: BEATS, bpm: 100, key: structuredClone(KEY) as never }, file('a'));
    await open('/song-lab/fp');
    expect(workers).toHaveLength(0);
    const slider = screen.getByRole('slider', { name: 'Waveform' });
    fireEvent.keyDown(slider, { key: 'ArrowRight' }); // 0:05, nearest beat 4.8
    fireEvent.click(screen.getByRole('button', { name: 'Set A' }));
    fireEvent.keyDown(slider, { key: 'ArrowRight' }); // 0:10, nearest beat 10.2
    fireEvent.click(screen.getByRole('button', { name: 'Set B' }));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Play' })));
    expect(tick(10.1)).toBe(10.1);
    expect(tick(10.25)).toBeCloseTo(4.8);
    const end = screen.getByRole('slider', { name: 'Loop end' });
    fireEvent.keyDown(end, { key: 'ArrowRight' }); // one beat on: 10.8
    expect(end).toHaveAttribute('aria-valuenow', '11');
    expect(tick(10.5)).toBe(10.5);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Snap to beats' }));
    fireEvent.click(screen.getByRole('button', { name: 'Clear loop' }));
    expect(screen.queryByRole('slider', { name: 'Loop start' })).toBeNull();
    fireEvent.keyDown(slider, { key: 'ArrowRight' }); // from 10.5 to 15.5, between beats 15 and 15.6
    fireEvent.click(screen.getByRole('button', { name: 'Set A' }));
    fireEvent.keyDown(slider, { key: 'ArrowRight' });
    fireEvent.click(screen.getByRole('button', { name: 'Set B' }));
    expect(tick(20.5)).toBe(15.5);
  });

  it('a failed analysis says so, apart from a song with no beat', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await putSong(session.id, meta('fp', 'Tune'), file('a'));
    await open('/song-lab/fp');
    const w = workers.at(-1)!;
    w.reply({ id: w.posted[0]!.id, error: 'boom' });
    expect(screen.getByText("Couldn't find the beat this time. Loops won't snap.")).toBeInTheDocument();
    expect(screen.queryByText(/No steady beat/)).toBeNull();
    expect(w.terminated).toBe(true);
  });

  it('Set B on the beat of A takes the next beat; an unsnapped end stops short of the song end', async () => {
    await putSong(session.id, { ...meta('fp', 'Tune'), beats: BEATS, bpm: 100 }, file('a'));
    await open('/song-lab/fp');
    const slider = screen.getByRole('slider', { name: 'Waveform' });
    fireEvent.keyDown(slider, { key: 'ArrowRight' }); // 0:05, beat 4.8
    fireEvent.click(screen.getByRole('button', { name: 'Set A' }));
    fireEvent.click(screen.getByRole('button', { name: 'Set B' }));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Play' })));
    expect(tick(5.3)).toBe(5.3);
    expect(tick(5.45)).toBeCloseTo(4.8);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Snap to beats' }));
    fireEvent.keyDown(slider, { key: 'End' });
    fireEvent.click(screen.getByRole('button', { name: 'Set B' }));
    expect(tick(199.96)).toBeCloseTo(4.8);
  });

  it('a speed sets the playback rate', async () => {
    await putSong(session.id, meta('fp', 'Tune'), file('a'));
    await open('/song-lab/fp');
    fireEvent.click(screen.getByRole('button', { name: '50%' }));
    expect(els.at(-1)!.playbackRate).toBe(0.5);
    expect(screen.getByRole('button', { name: '50%' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: '100%' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('explains the loop and slow-down, then finding the key, once per device each and one at a time in page order', async () => {
    await putSong(session.id, meta('fp', 'Tune'), file('a'));
    const router = await open('/song-lab/fp');
    const gotIt = (text: RegExp) => within(screen.getByText(text).parentElement!).getByRole('button', { name: 'Got it' });
    expect(screen.getByText('Loop a phrase and slow it down to hear each note. The pitch stays the same.')).toBeInTheDocument();
    expect(screen.queryByText(/Find home by ear first/)).toBeNull(); // one at a time
    // Using another part doesn't switch intros (nothing moves under the finger).
    fireEvent.pointerDown(screen.getByRole('button', { name: 'C4' }), { button: 0 });
    expect(screen.getByText(/Loop a phrase/)).toBeInTheDocument();
    expect(screen.queryByText(/Find home by ear first/)).toBeNull();
    fireEvent.click(gotIt(/Loop a phrase/));
    expect(screen.queryByText(/Loop a phrase/)).toBeNull();
    expect(
      screen.getByText('Find home by ear first: play the song, try notes with the drone, then pick home. Then see what the analyser thinks.'),
    ).toBeInTheDocument();
    fireEvent.click(gotIt(/Find home by ear first/));
    await act(() => router.navigate({ to: '/song-lab' }));
    await act(() => router.navigate({ to: '/song-lab/$fingerprint', params: { fingerprint: 'fp' } }));
    await act(() => new Promise((r) => setTimeout(r, 50)));
    expect(screen.queryByText(/Loop a phrase/)).toBeNull();
    expect(screen.queryByText(/Find home by ear first/)).toBeNull();
  });

  it('Find notes is explained, asks for the key first (going to Find the key), and opens once a key is verified', async () => {
    await putSong(session.id, { ...meta('fp', 'Tune'), beats: BEATS, bpm: 100, key: structuredClone(KEY) as never }, file('a'));
    await open('/song-lab/fp');
    expect(screen.queryByText(/Tap degrees until one matches/)).toBeNull(); // explained once there is a key
    fireEvent.click(screen.getByRole('button', { name: 'Go to Find the key' }));
    expect(screen.getByRole('heading', { name: 'Find the key' })).toHaveFocus();
    fireEvent.pointerDown(screen.getByRole('button', { name: 'C4' }), { button: 0 });
    fireEvent.click(screen.getByRole('button', { name: 'Major' }));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Check' })));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Nailed it' })));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Mark C major as verified' })));
    expect(screen.getByText('Degrees in C major, the key you verified.')).toBeInTheDocument();
    expect(screen.queryByText(/^Loop a short phrase/)).toBeNull(); // after the intros before it
    fireEvent.click(within(screen.getByText(/^Loop a phrase/).parentElement!).getByRole('button', { name: 'Got it' }));
    fireEvent.click(within(screen.getByText(/^Find home by ear first/).parentElement!).getByRole('button', { name: 'Got it' }));
    expect(screen.getByText(/^Loop a short phrase and slow it down\. Tap degrees until one matches each note, and write the phrase down\./)).toBeInTheDocument();
    // The home key named per pointer: T on a keyboard, 1 on touch (CSS shows one).
    expect(screen.getByText('Press T to hear home.')).toHaveClass('pointer-fine:inline');
    expect(screen.getByText("Tap 1 to hear home; it's written down too, and Backspace removes it.")).toHaveClass('pointer-fine:hidden');
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Degree 1' }), { button: 0 });
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Degree 3' }), { button: 0 });
    // Backspace on a loop handle is the handle's; the written notes stay.
    fireEvent.click(screen.getByRole('button', { name: 'Set A' }));
    fireEvent.keyDown(screen.getByRole('slider', { name: 'Loop start' }), { key: 'Backspace' });
    expect(within(screen.getByRole('list', { name: 'Your notes' })).getAllByRole('listitem')).toHaveLength(2);
    fireEvent.keyDown(screen.getByRole('button', { name: 'Degree 3' }), { key: 'Backspace' });
    expect(within(screen.getByRole('list', { name: 'Your notes' })).getAllByRole('listitem')).toHaveLength(1);
  });

  it('picking a key starts or moves the drone, the slider sets its volume, and leaving the page stops it', async () => {
    await putSong(session.id, meta('fp', 'Tune'), file('a'));
    const router = await open('/song-lab/fp');
    expect(screen.getByText("Hold a note under the song. When it sounds like home, at rest, you've found the tonic.")).toBeInTheDocument();
    expect(screen.getByRole('slider', { name: 'Drone volume' })).toHaveValue('40');
    fireEvent.pointerDown(screen.getByRole('button', { name: 'G3' }), { button: 0 });
    expect(drone).toHaveBeenCalledWith(7, { gain: 0.4 });
    expect(screen.getByRole('button', { name: 'Drone' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.pointerDown(screen.getByRole('button', { name: 'A3' }), { button: 0 });
    expect(droneHandle.set).toHaveBeenCalledWith(9);
    expect(drone).toHaveBeenCalledTimes(1);
    fireEvent.change(screen.getByRole('slider', { name: 'Drone volume' }), { target: { value: '70' } });
    expect(droneHandle.setGain).toHaveBeenCalledWith(0.7);
    fireEvent.click(screen.getByRole('button', { name: 'Drone' }));
    expect(droneHandle.stop).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Drone' }));
    expect(drone).toHaveBeenLastCalledWith(9, { gain: 0.7 });
    droneHandle.stopped = true; // stopped elsewhere (stopAll)
    fireEvent.pointerDown(screen.getByRole('button', { name: 'C3' }), { button: 0 });
    expect(drone).toHaveBeenLastCalledWith(0, { gain: 0.7 });
    expect(drone).toHaveBeenCalledTimes(3);
    droneHandle.stopped = false;
    await act(() => router.navigate({ to: '/song-lab' }));
    expect(droneHandle.stop).toHaveBeenCalledTimes(2);
  });
});

describe('useSongPlayer', () => {
  beforeEach(fakeMedia);
  afterEach(() => vi.unstubAllGlobals());

  it('keeps the pitch when the rate changes, wraps a loop each frame, and frees the URL on unmount', async () => {
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb));
    vi.stubGlobal('cancelAnimationFrame', () => {});
    const song = file('a');
    const { result, unmount } = renderHook(() => useSongPlayer(song));
    const el = els.at(-1)!;
    act(() => result.current.setRate(0.75));
    expect(el.playbackRate).toBe(0.75);
    expect(el.preservesPitch).toBe(true);
    act(() => result.current.setLoop({ start: 4, end: 10 }));
    await act(async () => result.current.toggle());
    act(() => result.current.seek(9));
    act(() => frames.shift()!(0));
    expect(el.currentTime).toBe(9);
    el.currentTime = 10.02;
    act(() => frames.shift()!(0));
    expect(el.currentTime).toBe(4);
    expect(result.current.position).toBe(4);
    act(() => result.current.setLoop(null));
    el.currentTime = 12;
    act(() => frames.shift()!(0));
    expect(el.currentTime).toBe(12);
    unmount();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:song');
  });
});
