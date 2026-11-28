import { File as NodeFile } from 'node:buffer';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const handle = vi.hoisted(() => ({ stop: vi.fn(), at: 0 }));
const playBuffer = vi.hoisted(() => vi.fn(() => ({ startsAt: 0, position: () => handle.at, stop: handle.stop })));
vi.mock('../src/lib/audio', () => ({
  audio: { loadBuffer: async () => ({ duration: 200 }), playBuffer, stopAll: vi.fn(), unlock: async () => {} },
  useAudioState: () => 'ready',
}));
const session = vi.hoisted(() => ({ id: 'u1' }));
vi.mock('../src/lib/auth', () => ({ useSession: () => ({ data: { user: { id: session.id } } }) }));

import { I18nProvider } from '@lingui/react';
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { i18n } from '../src/i18n';
import { Route as Song } from '../src/routes/song';
import { Route as SongLab } from '../src/routes/songlab';
import { listSongs, putSong } from '../src/songs/store';
import { stubDecoder } from './songs-fakes';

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

describe('song lab', () => {
  beforeEach(() => {
    session.id = `u${++seq}`;
    handle.stop.mockClear();
    playBuffer.mockClear();
    handle.at = 0;
  });
  afterEach(() => vi.unstubAllGlobals());

  it('says songs stay on the device; opening a file adds a row titled by its name', async () => {
    stubDecoder({ duration: 225 });
    await open('/song-lab');
    expect(screen.getByText('Open a song you own. It stays on this device: nothing is uploaded.')).toBeInTheDocument();
    await choose(file('My song.mp3'));
    expect(screen.getByRole('link', { name: /My song\s*3:45/ })).toBeInTheDocument();
    expect(await listSongs(session.id)).toHaveLength(1);
  });

  it('a file that is not audio says so, stores nothing and leaves no spinner (Review Focus 1)', async () => {
    stubDecoder({ fail: true });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await open('/song-lab');
    await choose(file('notes.pdf.mp3'));
    expect(screen.getByRole('alert')).toHaveTextContent("Couldn't read this file. Try an MP3, M4A, WAV or FLAC.");
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
    expect(await listSongs(session.id)).toEqual([]);
  });

  it('Delete asks first, then removes the song', async () => {
    await putSong(session.id, { fingerprint: 'fp', title: 'Old', addedAt: 1, durationSec: 60, peaks: new Float32Array(4) }, file('a'));
    await open('/song-lab');
    const confirm = vi.fn(() => false);
    vi.stubGlobal('confirm', confirm);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Delete Old' })));
    expect(confirm).toHaveBeenCalledWith('Delete Old from this device?');
    expect(screen.getByRole('link', { name: /Old/ })).toBeInTheDocument();
    confirm.mockReturnValue(true);
    fireEvent.click(screen.getByRole('button', { name: 'Delete Old' }));
    await waitFor(() => expect(screen.queryByRole('link', { name: /Old/ })).toBeNull());
    expect(await listSongs(session.id)).toEqual([]);
  });
});

describe('song page', () => {
  beforeEach(async () => {
    session.id = `u${++seq}`;
    handle.stop.mockClear();
    playBuffer.mockClear();
    await putSong(session.id, { fingerprint: 'fp', title: 'Tune', addedAt: 1, durationSec: 200, peaks: new Float32Array(1200) }, file('a'));
  });
  afterEach(() => vi.unstubAllGlobals());
  const play = () => act(async () => fireEvent.click(screen.getByRole('button', { name: 'Play' })));

  it('leaving the page mid-play stops the sound (Review Focus 4)', async () => {
    const router = await open('/song-lab/fp');
    await play();
    expect(playBuffer).toHaveBeenCalledWith({ duration: 200 }, { offset: 0 });
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument();
    await act(() => router.navigate({ to: '/song-lab' }));
    expect(handle.stop).toHaveBeenCalled();
  });

  it('Space plays and pauses, but not while typing the title; Enter saves it', async () => {
    await open('/song-lab/fp');
    const title = screen.getByRole('textbox', { name: 'Title' });
    title.focus();
    fireEvent.keyDown(title, { key: ' ', code: 'Space' });
    expect(playBuffer).not.toHaveBeenCalled();
    fireEvent.change(title, { target: { value: '  Better  ' } });
    fireEvent.keyDown(title, { key: 'Enter' });
    await act(async () => {});
    expect((await listSongs(session.id))[0]!.title).toBe('Better');
    act(() => void fireEvent.keyDown(document.body, { key: ' ', code: 'Space' }));
    expect(playBuffer).toHaveBeenCalledTimes(1);
    act(() => void fireEvent.keyDown(document.body, { key: ' ', code: 'Space' }));
    expect(handle.stop).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument();
  });

  it('the waveform is a slider: arrows seek 5 s, and the readout follows', async () => {
    await open('/song-lab/fp');
    const slider = screen.getByRole('slider', { name: 'Waveform' });
    fireEvent.keyDown(slider, { key: 'ArrowRight' });
    fireEvent.keyDown(slider, { key: 'ArrowRight' });
    expect(slider).toHaveAttribute('aria-valuenow', '10');
    expect(screen.getByText('0:10 / 3:20')).toBeInTheDocument();
    fireEvent.keyDown(slider, { key: 'ArrowLeft' });
    expect(slider).toHaveAttribute('aria-valuenow', '5');
    await play();
    expect(playBuffer).toHaveBeenLastCalledWith({ duration: 200 }, { offset: 5 });
    fireEvent.keyDown(slider, { key: 'End' });
    expect(playBuffer).toHaveBeenLastCalledWith({ duration: 200 }, { offset: 200 });
  });
});
