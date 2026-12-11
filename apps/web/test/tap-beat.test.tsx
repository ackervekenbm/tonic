// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { act, fireEvent, render, screen } from '@testing-library/react';
import type { NoteEvent } from '@tonic/engine';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const fake = vi.hoisted(() => ({
  now: 0,
  getState: () => 'ready',
  subscribe: () => () => {},
  unlock: async () => {},
  currentTime: () => 0,
  play: vi.fn((es: NoteEvent[]) => ({ startsAt: 0, endsAt: Math.max(0, ...es.map((e) => e.time + e.duration)), stop() {} })),
  playNow: vi.fn(),
  stopAll() {},
  pianoAvailable: () => true,
  audioTimeAt: () => fake.now,
  outputLatency: () => 0,
}));
const records = vi.hoisted(() => [] as unknown[]);
vi.mock('../src/lib/audio', () => ({ audio: fake, useAudioState: () => 'ready' }));
const log = vi.hoisted(() => ({ add: async (a: never) => void records.push(a), all: async () => [...records], subscribe: () => () => {} }));
vi.mock('../src/components/Shell', () => ({ useAttemptLog: () => log, useFirstPull: () => true }));
vi.mock('../src/lib/auth', () => ({ useSession: () => ({ data: { user: { id: 'u1' } } }) }));
vi.mock('@tonic/engine', async (orig) => ({ ...(await orig<object>()), newSeed: () => 7 }));

import { I18nProvider } from '@lingui/react';
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { generate, type TapBeatParams, type TapBeatQuestion } from '@tonic/engine';
import { ANSWER_UI, COACH, type AnswerProps } from '../src/exercises/registry';
import { i18n } from '../src/i18n';
import { setAudioChecked } from '../src/lib/audioCheck';
import { clearTapOffset, setTapOffset } from '../src/lib/tapOffset';
import { content } from '../src/practice/usePracticeSession';
import { _resetSeen } from '../src/progress/seen';
import { Route as Practice } from '../src/routes/practice';

const params: TapBeatParams = { target: 'beat', bpm: [90, 90], bars: 5, register: [48, 76], timbres: ['piano'] };
const q = generate({ id: 'tap-t', kind: 'tap-beat', params }, 7) as TapBeatQuestion;
const OFFSET = 180;

beforeAll(() => {
  content.skills.push({ id: 'rhythm.beat', title: 'Beat', mastery: 'ear' });
  content.templates.push({ id: 'tap-t', kind: 'tap-beat', params, questionCount: 10 });
  content.lessons.push({ id: 'tap-lesson', title: 'Tap', pages: [], exercises: ['tap-t'], skills: ['rhythm.beat'] });
});

const ui = (p: Partial<AnswerProps> = {}) => {
  const Answer = ANSWER_UI['tap-beat'];
  const onAnswer = vi.fn();
  render(
    <I18nProvider i18n={i18n}>
      <Answer q={q} phase="answering" onAnswer={onAnswer} onReplay={() => {}} onTonic={() => {}} selected={null} chosen={null} correct={null} lit={null} {...p} />
    </I18nProvider>,
  );
  return onAnswer;
};
// Taps at the given times (s from the groove's start), heard `late` s after; the fake clock maps each tap to that time.
const tapAt = (times: number[], late: number, tap: () => void) =>
  times.forEach((t) => {
    fake.now = t + late;
    tap();
  });
const pointer = () => fireEvent.pointerDown(screen.getByRole('button', { name: 'Tap' }));

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  localStorage.clear();
  clearTapOffset();
  fake.play.mockClear();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('tap-beat answer', () => {
  it('an uncalibrated device calibrates first, then sees Start', () => {
    ui();
    expect(screen.getByText('First, calibrate your taps for this device.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(fake.play).toHaveBeenCalledWith(expect.any(Array), 'click'); // the calibration clicks, not the groove
    tapAt([...Array(12).keys()].map((i) => (i * 60) / 90), 0.18, pointer);
    act(() => void vi.advanceTimersByTime(10_000));
    expect(screen.getByText('Calibrated for this device')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Recalibrate' })).toBeInTheDocument();
    fake.play.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(fake.play).toHaveBeenCalledWith(q.groove, 'piano');
  });

  it('Start plays the groove with a count-in; taps on time on a 180 ms device answer once, all hit', () => {
    setTapOffset(OFFSET);
    const onAnswer = ui();
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(fake.play).toHaveBeenCalledWith(q.groove, 'piano');
    expect(screen.getByRole('button', { name: 'Tap' })).toHaveFocus();
    act(() => void vi.advanceTimersByTime(10));
    expect(screen.getByText('Count-in')).toBeInTheDocument();
    tapAt(q.targets, OFFSET / 1000, pointer);
    act(() => void vi.advanceTimersByTime(30_000));
    expect(onAnswer.mock.calls).toEqual([['16/16 x0 0ms']]);
  });

  it('Space taps count; with no taps the take is answered as none', () => {
    setTapOffset(0);
    const onAnswer = ui();
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    tapAt(q.targets.slice(0, 8), 0, () => {
      const e = new KeyboardEvent('keydown', { code: 'Space', key: ' ', cancelable: true });
      window.dispatchEvent(e);
      expect(e.defaultPrevented).toBe(true);
    });
    act(() => void vi.advanceTimersByTime(30_000));
    expect(onAnswer).toHaveBeenLastCalledWith('8/16 x0 0ms');
    onAnswer.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    act(() => void vi.advanceTimersByTime(30_000));
    expect(onAnswer).toHaveBeenCalledWith('0/16 x0 -ms');
  });

  it('Replay starts the take over: the taps before it are dropped', () => {
    setTapOffset(0);
    const onAnswer = ui();
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    tapAt([0.1, 0.2, 0.3, 0.4, 0.5], 0, pointer);
    fireEvent.click(screen.getByRole('button', { name: 'Replay' }));
    expect(fake.play).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('button', { name: 'Tap' })).toHaveFocus();
    tapAt(q.targets, 0, pointer);
    act(() => void vi.advanceTimersByTime(30_000));
    expect(onAnswer.mock.calls).toEqual([['16/16 x0 0ms']]);
  });

  it('the count-in taps are not scored: tapping along with them and then every beat is all hit, none extra', () => {
    setTapOffset(0);
    const onAnswer = ui();
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    tapAt([0, 1, 2, 3].map((i) => (i * 60) / q.bpm), 0, pointer);
    tapAt(q.targets, 0, pointer);
    act(() => void vi.advanceTimersByTime(30_000));
    expect(onAnswer.mock.calls).toEqual([['16/16 x0 0ms']]);
  });

  it('leaving the answering phase mid-take (sound lost) stops the groove and never answers', () => {
    setTapOffset(0);
    const stop = vi.fn();
    fake.play.mockReturnValueOnce({ startsAt: 0, endsAt: 20, stop });
    const Answer = ANSWER_UI['tap-beat'];
    const onAnswer = vi.fn();
    const el = (phase: AnswerProps['phase']) => (
      <I18nProvider i18n={i18n}>
        <Answer q={q} phase={phase} onAnswer={onAnswer} onReplay={() => {}} onTonic={() => {}} selected={null} chosen={null} correct={null} lit={null} />
      </I18nProvider>
    );
    const { rerender } = render(el('answering'));
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    rerender(el('listening'));
    expect(stop).toHaveBeenCalled();
    rerender(el('answering'));
    act(() => void vi.advanceTimersByTime(30_000));
    expect(onAnswer).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
  });

  it('coach lines: what to tap, hits by target and which way they lean, late or early, no taps', () => {
    const phrase = generate({ id: 'p', kind: 'tap-beat', params: { ...params, target: 'phrase-end' } }, 7);
    const down = generate({ id: 'd', kind: 'tap-beat', params: { ...params, target: 'downbeat' } }, 7);
    const c = COACH['tap-beat'];
    expect(c.ask(q, false)).toBe('Tap every beat');
    expect(c.ask(down, false)).toBe('Tap beat 1 of each bar');
    expect(c.first(phrase, false).answering).toMatch(/^Tap Start: four clicks count you in \(1, 2, 3, 4\), then the groove plays\. .*once for each phrase.* Replay starts over\.$/);
    expect(c.explain(q, q.answer, '0/16 x0 -ms')).toBe('No taps heard — tap the big area, or press Space');
    expect(c.explain(q, q.answer, '16/16 x0 0ms')).toBe('16 of 16 beats, right on time');
    expect(c.explain(q, q.answer, '12/16 x4 10ms')).toBe('12 of 16 beats, 4 extra taps');
    expect(c.explain(down, down.answer, '4/4 x0 -35ms')).toBe('4 of 4 first beats, mostly a little early');
    expect(c.explain(phrase, phrase.answer, '1/2 x0 45ms')).toBe('1 of 2 phrase endings, mostly a little late');
    expect(c.explain(q, q.answer, '0/16 x6 -ms')).toBe('None of your taps landed near the beat');
    expect(c.explain(q, q.answer, '15/16 x0 90ms')).toBe('Your taps were about 90 ms late — try leaning in');
    expect(c.explain(q, q.answer, '15/16 x0 -75ms')).toBe('Your taps were about 75 ms early — try holding back');
  });
});

async function open() {
  vi.stubGlobal('scrollTo', vi.fn());
  records.length = 0;
  _resetSeen();
  setAudioChecked();
  setTapOffset(0);
  localStorage.setItem('tonic.seen.u1', JSON.stringify(['tap-lesson']));
  const root = createRootRoute();
  const app = createRoute({ getParentRoute: () => root, id: '_app' });
  const practice = createRoute({ getParentRoute: () => app, path: '/practice/$lessonId', component: Practice.options.component });
  const router = createRouter({
    routeTree: root.addChildren([app.addChildren([practice])]),
    history: createMemoryHistory({ initialEntries: ['/practice/tap-lesson'] }),
  });
  render(
    <I18nProvider i18n={i18n}>
      <RouterProvider router={router as never} />
    </I18nProvider>,
  );
  await act(async () => {});
}

describe('tap-beat in the player', () => {
  it('the warm-up guides the first take and logs nothing; no player Replay or Play tonic, and no key line', async () => {
    await open();
    expect(screen.getByText(/Warm-up/)).toBeInTheDocument();
    for (let i = 0; i < 5; i++) {
      await act(async () => void vi.advanceTimersByTime(50)); // the coach line fills a frame later
      if (i === 0) expect(screen.getByText(/^Tap Start: four clicks count you in/)).toBeInTheDocument();
      expect(screen.getByRole('status')).toHaveTextContent('Tap every beat');
      expect(screen.queryByRole('button', { name: 'Replay' })).toBeNull();
      // Timing is the question: home means nothing here.
      expect(screen.queryByRole('button', { name: 'Play tonic' })).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Start' }));
      tapAt(q.targets, 0, pointer);
      await act(async () => void vi.advanceTimersByTime((5 * 4 * 60 * 1000) / q.bpm + 610)); // just past the groove and its tail
      expect(screen.getByRole('status')).toHaveTextContent('Correct');
      expect(screen.getByRole('status')).toHaveTextContent('16 of 16 beats');
      expect(screen.getByRole('status')).not.toHaveTextContent('Key:');
      // A late tap right after the take doesn't skip the result; after a second it continues.
      await act(async () => void vi.advanceTimersByTime(500));
      fireEvent.pointerDown(screen.getByText('Tap anywhere to continue'), { button: 0 });
      expect(screen.getByRole('status')).toHaveTextContent('16 of 16 beats');
      await act(async () => void vi.advanceTimersByTime(600));
      fireEvent.pointerDown(screen.getByText('Tap anywhere to continue'), { button: 0 });
    }
    expect(await screen.findByText(/Warm-up done/)).toBeInTheDocument();
    expect(records).toHaveLength(0);
  });
});

describe('tap-beat calibration and retakes in the player', () => {
  it('an uncalibrated device: the guided line is about calibrating, with no Play tonic, and counts the clicks', async () => {
    await open();
    clearTapOffset();
    await act(async () => void vi.advanceTimersByTime(50));
    expect(screen.getByText(/^First, tap along to 12 clicks/)).toBeInTheDocument();
    expect(screen.queryByText(/^Tap Start/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Play tonic' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    act(() => void vi.advanceTimersByTime((2 * 60 * 1000) / 90 + 10)); // the third click heard
    expect(screen.getByText('3 of 12')).toBeInTheDocument();
    tapAt([...Array(12).keys()].map((i) => (i * 60) / 90), 0, pointer);
    await act(async () => void vi.advanceTimersByTime(10_000));
    // Calibrated: the line moves on to the take.
    expect(screen.getByText(/^Tap Start: four clicks count you in/)).toBeInTheDocument();
  });

  it('the result is labelled as the answer; a steady lean past the window is coached in place, with Recalibrate there', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    tapAt(q.targets, 0.2, pointer); // every beat, 0.2 s late
    await act(async () => void vi.advanceTimersByTime(30_000));
    expect(screen.getByRole('status')).toHaveTextContent(/^Your answer:\s*Not quite/);
    expect(screen.getByRole('status')).toHaveTextContent('None of your taps landed near the beat');
    expect(screen.getByText("Your taps were steady but about 0.2 s late. If that's this device's delay, recalibrate.")).toBeInTheDocument();
    // A practice take: the tap area spans the pad, and continuing is off (its line hidden by CSS while something is busy).
    fireEvent.click(screen.getByRole('button', { name: 'Practise again' }));
    expect(screen.getByRole('button', { name: 'Tap' }).parentElement).toHaveClass('w-full');
    expect(document.querySelector('[data-busy]')).not.toBeNull();
    expect(screen.getByText('Tap anywhere to continue').closest('div')).toHaveClass('group-has-[[data-busy]]/player:invisible');
    tapAt(q.targets, 0.2, pointer);
    await act(async () => void vi.advanceTimersByTime(30_000));
    expect(screen.getByText(/^Practice take: not a pass yet\./)).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(/^Your answer:\s*Not quite/); // the answer is still the first take
    fireEvent.click(screen.getByRole('button', { name: 'Recalibrate' }));
    fireEvent.click(screen.getByRole('button', { name: 'Start' })); // the calibration's Start
    // Calibrating here: a tap elsewhere doesn't skip the question.
    await act(async () => void vi.advanceTimersByTime(1500));
    fireEvent.pointerDown(screen.getAllByRole('status')[0]!, { button: 0 });
    await act(async () => void vi.advanceTimersByTime(1100));
    expect(screen.getByText(/of 12$/)).toBeInTheDocument();
    tapAt([...Array(12).keys()].map((i) => (i * 60) / 90), 0.2, pointer);
    await act(async () => void vi.advanceTimersByTime(10_000));
    expect(screen.getByText('Calibrated for this device')).toBeInTheDocument();
    expect(screen.queryByText(/steady but/)).toBeNull();
  });

  it('Practise again on the result runs a practice take: says whether it would pass, never logged, the question keeps its one answer', async () => {
    await open();
    // In the warm-up nothing counts, and the header already says so.
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    await act(async () => void vi.advanceTimersByTime(30_000));
    expect(screen.getByRole('button', { name: 'Practise again' })).toBeInTheDocument();
    expect(screen.queryByText(/first take/)).toBeNull();
    fireEvent.pointerDown(screen.getByText('Tap anywhere to continue'), { button: 0 });
    await act(async () => {});
    // Past the rest of the warm-up to the scored questions.
    for (let i = 1; i < 5; i++) {
      fireEvent.click(screen.getByRole('button', { name: 'Start' }));
      await act(async () => void vi.advanceTimersByTime(30_000));
      fireEvent.pointerDown(screen.getByText('Tap anywhere to continue'), { button: 0 });
      await act(async () => {});
    }
    fireEvent.click(await screen.findByRole('button', { name: 'Start' })); // "Warm-up done": start the scored questions
    await act(async () => void vi.advanceTimersByTime(50));
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    tapAt(q.targets.slice(0, 4), 0, pointer);
    await act(async () => void vi.advanceTimersByTime(30_000));
    expect(screen.getByRole('status')).toHaveTextContent('Not quite');
    expect(records).toHaveLength(1);
    // Said before the take runs, in a scored question.
    expect(screen.getByText("Practice takes don't count: your first take is your answer.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Practise again' }));
    tapAt(q.targets, 0, pointer);
    // Mid-take, a stray tap outside the tap area or Enter doesn't skip the question.
    await act(async () => void vi.advanceTimersByTime(3_000));
    fireEvent.pointerDown(screen.getByRole('status'), { button: 0 });
    fireEvent.keyDown(document.body, { key: 'Enter' });
    expect(screen.getByRole('button', { name: 'Tap' })).toBeInTheDocument();
    await act(async () => void vi.advanceTimersByTime(30_000));
    expect(screen.getByText('Practice take: that would pass. 16 of 16 beats, right on time.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Practise again' })).toHaveFocus();
    expect(screen.getByRole('status')).toHaveTextContent('Not quite');
    expect(records).toHaveLength(1);
    expect((records[0] as { answer: string }).answer).toBe('4/16 x0 0ms');
    // A take with no taps: not a pass, said as a sentence.
    fireEvent.click(screen.getByRole('button', { name: 'Practise again' }));
    await act(async () => void vi.advanceTimersByTime(30_000));
    expect(screen.getByText('Practice take: not a pass yet. No taps heard — tap the big area, or press Space.')).toBeInTheDocument();
    expect(records).toHaveLength(1);
    // Enter on the page (not a control) continues.
    fireEvent.keyDown(document.body, { key: 'Enter' });
    await act(async () => {});
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
  });
});
