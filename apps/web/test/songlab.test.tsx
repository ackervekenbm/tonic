import { File as NodeFile } from 'node:buffer';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const detach = vi.hoisted(() => vi.fn());
const attachMedia = vi.hoisted(() => vi.fn(() => ({ gain() {}, detach })));
vi.mock('../src/lib/audio', () => ({
  audio: { attachMedia, stopAll: vi.fn(), unlock: async () => {} },
  useAudioState: () => 'ready',
}));
const session = vi.hoisted(() => ({ id: 'u1' }));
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
import { listSongs, putSong } from '../src/songs/store';
import { stubDecoder } from './songs-fakes';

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

const meta = (fingerprint: string, title: string, addedAt = 1) => ({ fingerprint, title, addedAt, durationSec: 200, peaks: new Float32Array(1200) });

describe('song lab', () => {
  beforeEach(() => void (session.id = `u${++seq}`));
  afterEach(() => vi.unstubAllGlobals());

  it('says songs stay on the device; opening a file adds a row titled by its name', async () => {
    stubDecoder({ duration: 225 });
    await open('/song-lab');
    expect(screen.getByText('Open a song you own. It stays on this device: nothing is uploaded.')).toBeInTheDocument();
    await choose(file('My song.mp3'));
    expect(await screen.findByRole('link', { name: /My song\s*3:45/ })).toBeInTheDocument();
    expect(await listSongs(session.id)).toHaveLength(1);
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
    await open('/song-lab');
    await choose(file('First.mp3'));
    const decodes = made.length;
    await choose(file('Second.mp3')); // the same bytes
    expect(made.length).toBe(decodes);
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
    expect(screen.getByRole('alert')).toHaveTextContent("Couldn't delete this song. Try again.");
    fireEvent.click(screen.getByRole('button', { name: 'Delete Newer' }));
    await waitFor(() => expect(screen.queryByRole('link', { name: /Newer/ })).toBeNull());
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('link', { name: /Older/ })).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: 'Delete Older' }));
    await waitFor(() => expect(screen.getByLabelText('Open a song')).toHaveFocus());
    expect(await listSongs(session.id)).toEqual([]);
  });
});

describe('song page', () => {
  beforeEach(async () => {
    session.id = `u${++seq}`;
    fakeMedia();
    detach.mockClear();
    await putSong(session.id, meta('fp', 'Tune'), file('a'));
  });
  afterEach(() => vi.unstubAllGlobals());
  const play = () => act(async () => fireEvent.click(screen.getByRole('button', { name: 'Play' })));

  it('streams the stored file through the engine; leaving mid-play pauses, detaches and frees it (Review Focus 4)', async () => {
    const router = await open('/song-lab/fp');
    const el = els.at(-1)!;
    expect(attachMedia).toHaveBeenLastCalledWith(el);
    expect(el.src).toBe('blob:song');
    await play();
    expect(el.play).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument();
    await act(() => router.navigate({ to: '/song-lab' }));
    expect(el.pause).toHaveBeenCalled();
    expect(el.paused).toBe(true);
    expect(detach).toHaveBeenCalled();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:song');
  });

  it('a file that cannot play shows an alert and disables Play', async () => {
    await open('/song-lab/fp');
    act(() => void els.at(-1)!.dispatchEvent(new Event('error')));
    expect(screen.getByRole('alert')).toHaveTextContent("Couldn't read this file.");
    expect(screen.getByRole('button', { name: 'Play' })).toBeDisabled();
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
    fireEvent.change(title, { target: { value: '  Better  ' } });
    fireEvent.keyDown(title, { key: 'Enter' });
    await act(async () => {});
    expect((await listSongs(session.id))[0]!.title).toBe('Better');
    await act(async () => void fireEvent.keyDown(document.body, { key: ' ', code: 'Space' }));
    expect(el.play).toHaveBeenCalledTimes(1);
    await act(async () => void fireEvent.keyDown(document.body, { key: ' ', code: 'Space' }));
    expect(el.pause).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument();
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
