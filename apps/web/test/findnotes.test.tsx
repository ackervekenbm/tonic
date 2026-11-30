// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { cadence, type PitchClass } from '@tonic/engine';
import type { AttemptRecord } from '@tonic/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const playNow = vi.hoisted(() => vi.fn());
const play = vi.hoisted(() => vi.fn<(es: { midi: number; time: number }[], timbre: string) => unknown>(() => ({ startsAt: 0, endsAt: 1, stop() {} })));
vi.mock('../src/lib/audio', () => ({ audio: { playNow, play, currentTime: () => 0, outputLatency: () => 0 }, useAudioState: () => 'ready' }));
const log = vi.hoisted(() => ({ attempts: [] as AttemptRecord[], all: async () => log.attempts, subscribe: () => () => {} }));
vi.mock('../src/components/Shell', () => ({ useAttemptLog: () => log }));

import { I18nProvider } from '@lingui/react';
import { i18n } from '../src/i18n';
import { FindNotes } from '../src/songs/FindNotes';
import { songAttempt, type AnswerMode } from '../src/songs/songAttempt';
import { getSong, putSong, type SongMeta } from '../src/songs/store';

const FP = 'e'.repeat(64);
const song: SongMeta = { fingerprint: FP, title: 'Tune', addedAt: 1, durationSec: 200, peaks: new Float32Array(2), updatedAt: new Date(0).toISOString() };
const answer = (tonic: PitchClass, mode: AnswerMode, now: number, fingerprint = FP) =>
  songAttempt({ fingerprint, tonic, mode, verifiedKey: null, grade: { selfGrade: 'close' }, latencyMs: 1, now });
let user = 0;

async function show(verifiedKey: string | null, s: SongMeta = song, userId = `fn${++user}`, playing = false) {
  const onFindKey = vi.fn();
  const onToggle = vi.fn();
  const r = render(
    <I18nProvider i18n={i18n}>
      <FindNotes song={s} userId={userId} verifiedKey={verifiedKey} onFindKey={onFindKey} playing={playing} onToggle={onToggle} intro={<p>Intro</p>} />
    </I18nProvider>,
  );
  await act(async () => {});
  return { onFindKey, onToggle, userId, unmount: r.unmount };
}
const press = (d: string) => fireEvent.pointerDown(screen.getByRole('button', { name: `Degree ${d}` }), { button: 0 });

describe('Find notes', () => {
  beforeEach(() => {
    log.attempts = [];
    playNow.mockClear();
    play.mockClear();
  });

  it('needs a key: without one it asks to find the key first, and the button goes to that panel', async () => {
    log.attempts = [answer(9, 'major', 1, 'f'.repeat(64))]; // another song's answer doesn't count
    const { onFindKey } = await show(null);
    expect(screen.queryByRole('button', { name: 'Degree 1' })).toBeNull();
    expect(screen.queryByText('Intro')).toBeNull(); // explained once there is a key
    fireEvent.click(screen.getByRole('button', { name: 'Go to Find the key' }));
    expect(onFindKey).toHaveBeenCalled();
  });

  it('degree presses play in the verified key on piano, around the middle of the keyboard', async () => {
    await show('D:major');
    expect(screen.getByText('Degrees in D major, the key you verified.')).toBeInTheDocument();
    press('1');
    expect(playNow).toHaveBeenLastCalledWith(62, 'piano');
    press('5');
    expect(playNow).toHaveBeenLastCalledWith(69, 'piano');
  });

  it('with no verified key it uses the last answer for this song; Not sure counts as major', async () => {
    log.attempts = [answer(9, '?', 2000), answer(0, 'major', 1000)];
    await show(null);
    expect(screen.getByText('Degrees in A major, from your last answer.')).toBeInTheDocument();
    press('1');
    expect(playNow).toHaveBeenLastCalledWith(57, 'piano');
  });

  it('an answer just checked on the page counts at once, before it is graded or logged, over an older one (m9)', async () => {
    log.attempts = [answer(0, 'major', 1000)];
    render(
      <I18nProvider i18n={i18n}>
        <FindNotes song={song} userId={`fn${++user}`} verifiedKey={null} checkedKey={{ tonic: 9, mode: 'minor' }} onFindKey={() => {}} playing={false} onToggle={() => {}} />
      </I18nProvider>,
    );
    await act(async () => {});
    expect(screen.getByText('Degrees in A minor, from your last answer.')).toBeInTheDocument();
  });

  it('works in minor: the pad shows ♭3 and plays C for 3 in A minor, over a minor cadence', async () => {
    await show('A:minor');
    expect(screen.getByText('Degrees in A minor, the key you verified.')).toBeInTheDocument();
    const flat3 = screen.getByRole('button', { name: 'Degree flat 3' });
    expect(flat3).toHaveTextContent('♭3');
    expect(flat3.style.backgroundColor).toBe('var(--degree-3)');
    press('flat 3');
    expect(playNow).toHaveBeenLastCalledWith(60, 'piano'); // home A3 (57), so ♭3 is C4
    expect(screen.getByRole('listitem')).toHaveTextContent('♭3');
    fireEvent.click(screen.getByRole('button', { name: 'Play my notes' }));
    const [events] = play.mock.calls[0]!;
    expect(events.slice(0, -1)).toEqual(cadence({ tonic: 9, mode: 'minor' }, 57));
  });

  it('works in Mixolydian: ♭7 in G Mixolydian plays F', async () => {
    await show('G:mixolydian');
    press('flat 7');
    expect(playNow).toHaveBeenLastCalledWith(65, 'piano'); // home G3 (55)
  });

  it('works in Dorian: a verified D Dorian song shows a plain 6 and plays the bright 6, B', async () => {
    await show('D:dorian');
    expect(screen.getByText('Degrees in D Dorian, the key you verified.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Degree 6' })).toHaveTextContent(/^6$/);
    press('6');
    expect(playNow).toHaveBeenLastCalledWith(71, 'piano'); // home D4 (62), B4 not B♭4
  });

  it('writes the phrase in slots (Backspace, Clear), plays it over a cadence, and keeps it with the song after a reload', async () => {
    const userId = `fn${++user}`;
    await putSong(userId, song, new Blob([]));
    const first = await show('C:major', (await getSong(userId, FP))!, userId);
    press('1');
    press('3');
    press('5');
    press('4');
    fireEvent.keyDown(document.body, { key: 'Backspace' });
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    expect(screen.getByText('3 notes')).toBeInTheDocument(); // announced
    fireEvent.click(screen.getByRole('button', { name: 'Play my notes' }));
    const [events, timbre] = play.mock.calls[0]!;
    expect(timbre).toBe('piano');
    expect(events.slice(-3).map((e) => e.midi)).toEqual([60, 64, 67]); // after the cadence
    expect(events.slice(0, -3)).toEqual(cadence({ tonic: 0, mode: 'major' }, 60));
    await waitFor(async () => expect((await getSong(userId, FP))?.notes).toEqual(['1', '3', '5']));
    first.unmount();

    await show('C:major', (await getSong(userId, FP))!, userId);
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['1', '3', '5']);
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    await waitFor(async () => expect((await getSong(userId, FP))?.notes).toEqual([]));
  });

  it('Play my notes pauses a playing song first; the panel plays and pauses the song too', async () => {
    const { onToggle } = await show('C:major', song, `fn${++user}`, true);
    expect(screen.getByText('Intro')).toBeInTheDocument();
    press('1');
    fireEvent.click(screen.getByRole('button', { name: 'Play my notes' }));
    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(play).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Pause the song' }));
    expect(onToggle).toHaveBeenCalledTimes(2);
  });

  it('a paused song stays paused under Play my notes', async () => {
    const { onToggle } = await show('C:major');
    press('1');
    fireEvent.click(screen.getByRole('button', { name: 'Play my notes' }));
    expect(onToggle).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Play the song' })).toBeInTheDocument();
  });

  it('typing a digit in a text field writes nothing', async () => {
    await show('C:major');
    const input = document.body.appendChild(document.createElement('input'));
    fireEvent.keyDown(input, { key: '3' });
    expect(playNow).not.toHaveBeenCalled();
    input.remove();
  });
});
