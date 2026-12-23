// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { analyseKey, type KeyAnalysis } from '@tonic/engine';
import { AttemptRecord } from '@tonic/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const playNow = vi.hoisted(() => vi.fn());
vi.mock('../src/lib/audio', () => ({ audio: { playNow } }));
const attempts = vi.hoisted(() => [] as AttemptRecord[]);
vi.mock('../src/components/Shell', () => ({ useAttemptLog: () => log }));
const log = vi.hoisted(() => ({ add: async (a: AttemptRecord) => void attempts.push(a), all: async () => [...attempts] }));

import { I18nProvider } from '@lingui/react';
import { i18n } from '../src/i18n';
import { setNotation } from '../src/lib/notation';
import { FindKey } from '../src/songs/FindKey';
import { getSong, putSong, type SongMeta } from '../src/songs/store';
import type { Analysis } from '../src/songs/useAnalysis';

const g = (tonic: number, mode: string, confidence: number) => ({ tonic, mode, confidence }) as KeyAnalysis['candidates'][number];
const key = (over: Partial<KeyAnalysis> = {}): KeyAnalysis => ({
  best: g(9, 'minor', 0.6),
  candidates: [g(9, 'minor', 0.6), g(0, 'major', 0.3), g(4, 'minor', 0.05)],
  tuningCents: 0,
  timeline: [
    { start: 0, end: 80, tonic: 9, mode: 'minor', confidence: 0.6 },
    { start: 80, end: 200, tonic: 11, mode: 'minor', confidence: 0.5 },
  ],
  clear: true,
  ...over,
});
const done = (k: KeyAnalysis | null): Analysis => ({ status: 'done', beats: null, keyStatus: k ? 'done' : 'failed', key: k, progress: 1 });
const song: SongMeta = { fingerprint: 'f'.repeat(64), title: 'Tune', addedAt: 1, durationSec: 200, peaks: new Float32Array(2), updatedAt: new Date(0).toISOString() };
let user = 0;

function show(analysis: Analysis, s: Partial<SongMeta> = {}, before?: (userId: string) => void) {
  const onHome = vi.fn();
  const userId = `fk${++user}`;
  before?.(userId);
  const el = (a: Analysis) => (
    <I18nProvider i18n={i18n}>
      <FindKey song={{ ...song, ...s }} userId={userId} analysis={a} onHome={onHome} />
    </I18nProvider>
  );
  const r = render(el(analysis));
  return { onHome, userId, rerender: (a: Analysis) => r.rerender(el(a)) };
}
const answer = (note: string, mode: 'Major' | 'Minor' | 'Mixolydian' | 'Dorian' | 'Not sure') => {
  fireEvent.pointerDown(screen.getByRole('button', { name: note }), { button: 0 });
  fireEvent.click(screen.getByRole('button', { name: mode }));
};
const check = () => act(async () => fireEvent.click(screen.getByRole('button', { name: 'Check' })));

describe('Find the key', () => {
  beforeEach(() => {
    attempts.length = 0;
    playNow.mockClear();
    localStorage.clear();
  });

  it('answer first: the analyser is not in the page until Check; picking home plays it and tells the drone', async () => {
    const { onHome } = show(done(key()));
    expect(screen.getByRole('button', { name: 'Check' })).toBeDisabled();
    expect(screen.getByText(/Mixolydian or Dorian/)).toBeInTheDocument();
    answer('A4', 'Minor');
    expect(playNow).toHaveBeenCalledWith(69, 'piano');
    expect(onHome).toHaveBeenCalledWith(9);
    expect(document.body.textContent).not.toMatch(/Likely|could be|C major|B minor/);
    await check();
    expect(screen.getByText('Likely A minor; could be C major, its relative major: same notes, different home.')).toBeInTheDocument();
    expect(screen.getByText('0:00–1:20 A minor, 1:20–3:20 B minor')).toBeInTheDocument();
    // The checked pick stays locked in full accent with a tick (not a faded disabled pill); the others fade.
    const minor = screen.getByRole('button', { name: 'Minor' });
    expect(minor).toBeDisabled();
    expect(minor).toHaveAttribute('aria-pressed', 'true');
    expect(minor.className).toContain('aria-pressed:disabled:opacity-100');
    expect(minor.querySelector('svg')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Major' }).querySelector('svg')).toBeNull();
  });

  it('a parallel runner-up is named as such; an unrelated one plainly (Review Focus 3)', async () => {
    show(done(key({ candidates: [g(9, 'minor', 0.6), g(9, 'major', 0.3)] })));
    answer('A4', 'Minor');
    await check();
    expect(screen.getByText('Likely A minor; could be A major, its parallel major: same home, different notes.')).toBeInTheDocument();
    cleanup();
    show(done(key({ candidates: [g(0, 'major', 0.6), g(0, 'minor', 0.3)] })));
    answer('C4', 'Major');
    await check();
    expect(screen.getByText('Likely C major; could be C minor, its parallel minor: same home, different notes.')).toBeInTheDocument();
    cleanup();
    show(done(key({ candidates: [g(9, 'minor', 0.6), g(4, 'minor', 0.3)] })));
    answer('A4', 'Minor');
    await check();
    expect(screen.getByText('Likely A minor; could be E minor')).toBeInTheDocument();
    cleanup();
    show(done(key({ candidates: [g(7, 'mixolydian', 0.6), g(0, 'major', 0.3)] })), {}, (u) => localStorage.setItem(`tonic.seen.${u}`, JSON.stringify(['modes-which'])));
    answer('G4', 'Major');
    await check();
    expect(screen.getByText('Likely G Mixolydian; could be C major')).toBeInTheDocument();
  });

  it('names no mode before Which mode? is taught: Dorian reads as minor, Mixolydian as major; a verified modal key shows them (M9)', async () => {
    const modal = key({
      best: g(9, 'dorian', 0.6),
      candidates: [g(9, 'dorian', 0.6), g(7, 'mixolydian', 0.2), g(0, 'major', 0.1)],
      timeline: [
        { start: 0, end: 80, tonic: 9, mode: 'dorian', confidence: 0.6 },
        { start: 80, end: 200, tonic: 9, mode: 'minor', confidence: 0.5 },
      ],
    });
    const onCheck = vi.fn();
    render(
      <I18nProvider i18n={i18n}>
        <FindKey song={song} userId="fk-fold" analysis={done(modal)} onHome={() => {}} onCheck={onCheck} />
      </I18nProvider>,
    );
    expect(screen.getByText('Some songs use other modes, like Mixolydian or Dorian. They come later, in Minor & modes.')).toBeInTheDocument();
    answer('A4', 'Not sure');
    await check();
    expect(onCheck).toHaveBeenCalledWith({ tonic: 9, mode: 'major' });
    // A Dorian reads as A minor, G Mixolydian as G major; the timeline's A Dorian and A minor merge into one segment.
    expect(screen.getByText('Likely A minor; could be G major')).toBeInTheDocument();
    expect(screen.getByText('0:00–3:20 A minor')).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/A Dorian|G Mixolydian/);
    cleanup();
    show(done(modal), { verifiedKey: 'A:dorian' });
    answer('A4', 'Dorian');
    await check();
    expect(screen.getByText(/^Likely A Dorian/)).toBeInTheDocument();
  });

  it('a weak runner-up is not named; an unclear song says so', async () => {
    show(done(key({ candidates: [g(9, 'minor', 0.9), g(0, 'major', 0.1)] })));
    answer('A4', 'Minor');
    await check();
    expect(screen.getByText('Likely A minor')).toBeInTheDocument();
    expect(screen.queryByText(/could be/)).toBeNull();
  });

  it('a silent song has no candidates at all: still "No clear key"', async () => {
    show(done(analyseKey(new Float32Array(20 * 11025), 11025)));
    answer('A4', 'Minor');
    await check();
    expect(screen.getByText('No clear key: trust your ear here')).toBeInTheDocument();
  });

  it('No clear key: trust your ear here', async () => {
    show(done(key({ best: null, clear: false })));
    answer('C4', 'Major');
    await check();
    expect(screen.getByText('No clear key: trust your ear here')).toBeInTheDocument();
    expect(screen.queryByText(/Likely/)).toBeNull();
  });

  it('key names follow the notation setting', async () => {
    setNotation('fixed-do');
    show(done(key({ candidates: [g(1, 'minor', 0.6), g(4, 'major', 0.3)] })));
    answer('do4', 'Minor');
    await check();
    expect(screen.getByText('Likely do♯ minor; could be mi major, its relative major: same notes, different home.')).toBeInTheDocument();
  });

  it('without a verified key: self-graded with the coach line, logged as correct: null + selfGrade; Try again starts over', async () => {
    show(done(key()));
    answer('A4', 'Minor');
    await check();
    expect(attempts).toHaveLength(0);
    expect(screen.getByText('Compare with the drone: does your home feel like rest?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Nailed it' }));
    await waitFor(() => expect(attempts).toHaveLength(1));
    expect(attempts[0]).toMatchObject({ correct: null, selfGrade: 'nailed', key: 'A:minor', params: { verified: false } });
    expect(AttemptRecord.safeParse(attempts[0]).success).toBe(true);
    expect(screen.queryByRole('button', { name: 'Nailed it' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.queryByText(/Likely/)).toBeNull();
    answer('C4', 'Major');
    await check();
    fireEvent.click(screen.getByRole('button', { name: 'Missed' }));
    await waitFor(() => expect(attempts).toHaveLength(2));
  });

  it('checked before the analyser is done: waits with progress, then reveals; no self-grade until then', async () => {
    const { rerender } = show({ status: 'done', beats: null, keyStatus: 'finding', key: null, progress: 0.4 });
    answer('A4', 'Minor');
    expect(screen.getByRole('button', { name: 'Check' })).toBeEnabled();
    await check();
    expect(screen.getByText('Still listening to the song…')).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Listening' })).toHaveAttribute('aria-valuenow', '40');
    expect(screen.queryByRole('button', { name: 'Nailed it' })).toBeNull();
    rerender(done(key()));
    expect(screen.getByText('Likely A minor; could be C major, its relative major: same notes, different home.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Nailed it' })).toBeInTheDocument();
  });

  it('a failed analysis still lets the learner grade themselves', async () => {
    show(done(null));
    answer('A4', 'Minor');
    await check();
    expect(screen.getByText("Couldn't find the key this time. Trust your ear here.")).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument();
  });

  it('with a verified key: leads with it and logs an auto-graded attempt at Check', async () => {
    show(done(key({ candidates: [g(0, 'major', 0.6), g(9, 'minor', 0.3)] })), { verifiedKey: 'A:minor' });
    expect(document.body.textContent).not.toMatch(/marked|A minor/);
    answer('A4', 'Not sure');
    await check();
    expect(screen.getByText('You marked this song as A minor.')).toBeInTheDocument();
    expect(screen.getByText("Right: that's home.")).toBeInTheDocument();
    expect(screen.getByText('Likely C major; could be A minor, its relative minor: same notes, different home.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Nailed it' })).toBeNull();
    await waitFor(() => expect(attempts).toHaveLength(1));
    expect(attempts[0]).toMatchObject({ correct: true, selfGrade: null, key: 'A:?', params: { verified: true, verifiedKey: 'A:minor' } });
  });

  it('a right home with the wrong mode is logged wrong, and says why', async () => {
    show(done(key()), { verifiedKey: 'A:minor' });
    answer('A4', 'Major');
    await check();
    expect(screen.getByText('Home is right; the mode is minor.')).toBeInTheDocument();
    await waitFor(() => expect(attempts[0]).toMatchObject({ correct: false, key: 'A:major' }));
  });

  it('a modal verified key explains the mode', async () => {
    show(done(key()), { verifiedKey: 'G:mixolydian' });
    answer('G4', 'Major');
    await check();
    expect(screen.getByText('Home is right; the mode is Mixolydian: major with a ♭7.')).toBeInTheDocument();
    await waitFor(() => expect(attempts[0]).toMatchObject({ correct: false, key: 'G:major' }));
  });

  it('a verified Mixolydian song grades a Mixolydian answer right; Dorian against minor says why', async () => {
    show(done(key()), { verifiedKey: 'G:mixolydian' });
    answer('G4', 'Mixolydian');
    await check();
    expect(screen.getByText("Right: that's home.")).toBeInTheDocument();
    await waitFor(() => expect(attempts[0]).toMatchObject({ correct: true, key: 'G:mixolydian', params: { mode: 'mixolydian', verifiedKey: 'G:mixolydian' } }));
    cleanup();
    show(done(key()), { verifiedKey: 'D:dorian' });
    answer('D4', 'Minor');
    await check();
    expect(screen.getByText('Home is right; the mode is Dorian: minor with a bright 6.')).toBeInTheDocument();
  });

  it('offers Mixolydian and Dorian only once Which mode? is seen or the modes were practised', async () => {
    const modeButtons = () => screen.queryAllByRole('button', { name: /^(Mixolydian|Dorian)$/ });
    show(done(key()));
    expect(screen.getByRole('heading', { name: 'Major or minor?' })).toBeInTheDocument();
    expect(modeButtons()).toHaveLength(0);
    cleanup();
    show(done(key()), {}, (userId) => localStorage.setItem(`tonic.seen.${userId}`, JSON.stringify(['modes-which'])));
    expect(screen.getByRole('heading', { name: 'Which mode?' })).toBeInTheDocument();
    expect(modeButtons()).toHaveLength(2);
    expect(screen.queryByText(/They come later/)).toBeNull();
    cleanup();
    // A pair lesson alone (major vs Mixolydian, minor vs Dorian) is not Which mode? yet.
    attempts.push({ skillIds: ['mode.mixolydian'] } as unknown as AttemptRecord, { skillIds: ['mode.dorian'] } as unknown as AttemptRecord);
    show(done(key()));
    await act(async () => {});
    expect(modeButtons()).toHaveLength(0);
    cleanup();
    attempts.push({ skillIds: ['mode.modal'] } as unknown as AttemptRecord);
    show(done(key()));
    await waitFor(() => expect(modeButtons()).toHaveLength(2));
  });

  it('marks a modal answer as verified', async () => {
    const { userId } = show(done(key()), {}, (u) => localStorage.setItem(`tonic.seen.${u}`, JSON.stringify(['modes-which'])));
    await putSong(userId, song, new Blob([]));
    answer('D4', 'Dorian');
    await check();
    fireEvent.click(screen.getByRole('button', { name: 'Nailed it' }));
    fireEvent.click(screen.getByRole('button', { name: 'Mark D Dorian as verified' }));
    await waitFor(async () => expect((await getSong(userId, song.fingerprint))?.verifiedKey).toBe('D:dorian'));
  });

  it('a verified key is never replaced by Mark: only Clear is offered', async () => {
    show(done(key()), { verifiedKey: 'A:minor' });
    answer('C4', 'Major');
    await check();
    expect(screen.getByText('Not quite: this song is in A minor.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Mark / })).toBeNull();
    expect(screen.getByRole('button', { name: 'Clear verified key' })).toBeInTheDocument();
  });

  it('Check moves focus to the reveal, Try again back to the keyboard; one status region is always there', async () => {
    const { rerender } = show({ status: 'done', beats: null, keyStatus: 'finding', key: null, progress: null });
    const status = screen.getByRole('status');
    expect(status).toBeEmptyDOMElement();
    answer('A4', 'Minor');
    await check();
    expect(status.parentElement).toHaveFocus();
    expect(status).toHaveTextContent('Still listening to the song…');
    expect(screen.getByRole('progressbar', { name: 'Listening' })).not.toHaveAttribute('aria-valuenow'); // indeterminate until the worker reports
    rerender(done(key()));
    expect(screen.getAllByRole('status')).toEqual([status]);
    expect(status).toHaveTextContent('Likely A minor; could be C major, its relative major: same notes, different home.');
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByRole('group', { name: "Where's home?" })).toHaveFocus();
    expect(status).toBeEmptyDOMElement();
  });

  it('marks the answer as verified on the song, and clears it', async () => {
    const { userId } = show(done(key()));
    await putSong(userId, song, new Blob([]));
    answer('A4', 'Minor');
    await check();
    expect(screen.queryByRole('button', { name: 'Mark A minor as verified' })).toBeNull(); // graded first
    fireEvent.click(screen.getByRole('button', { name: 'Nailed it' }));
    expect(screen.getByText(/a source you trust, like sheet music/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Mark A minor as verified' }));
    await waitFor(async () => expect((await getSong(userId, song.fingerprint))?.verifiedKey).toBe('A:minor'));
    expect(screen.queryByRole('button', { name: 'Mark A minor as verified' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Clear verified key' }));
    await waitFor(async () => expect((await getSong(userId, song.fingerprint))?.verifiedKey).toBeNull());
  });
});
