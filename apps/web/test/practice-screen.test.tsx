// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { NoteEvent } from '@tonic/engine';
import { afterEach, describe, expect, it, vi } from 'vitest';

// Audio clock fixed at 0: each play() ends after its events' length.
const fake = vi.hoisted(() => ({
  getState: () => 'ready',
  subscribe: () => () => {},
  unlock: async () => {},
  currentTime: () => 0, outputLatency: () => 0,
  play: vi.fn((es: NoteEvent[]) => ({ startsAt: 0, endsAt: Math.max(...es.map((e) => e.time + e.duration)), stop() {} })),
  playNow() {},
  stopAll() {},
  pianoAvailable: () => true,
}));
const records = vi.hoisted(() => [] as unknown[]);
vi.mock('../src/lib/audio', () => ({ audio: fake, useAudioState: () => 'ready' }));
const log = vi.hoisted(() => ({ add: async (a: unknown) => void records.push(a), all: async () => [...records], subscribe: () => () => {} }));
vi.mock('../src/components/Shell', () => ({ useAttemptLog: () => log, useFirstPull: () => true }));
vi.mock('../src/lib/auth', () => ({ useSession: () => ({ data: { user: { id: 'u1' } } }) }));

import { I18nProvider } from '@lingui/react';
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { i18n } from '../src/i18n';
import { clearAudioChecked, setAudioChecked } from '../src/lib/audioCheck';
import { generate, generateDegreeId, type DegreeIdParams } from '@tonic/engine';
import { COACH, SOUND } from '../src/exercises/registry';
import { content } from '../src/practice/usePracticeSession';
import { _resetSeen } from '../src/progress/seen';
import { guide, guidedHere, Route as Practice } from '../src/routes/practice';
import { Route as Session } from '../src/routes/session';

// A lesson already practised (one earlier attempt), or only read (seen), or neither.
const earlier = {
  templateId: 'deg-1-5-major',
  skillIds: ['home.1-vs-5'],
  key: 'C:major',
  timbre: 'piano',
  correct: true,
  selfGrade: null,
  clientTs: new Date(1_700_000_000_000).toISOString(),
};
async function open(path: string, history: 'practised' | 'seen' | 'new' = 'practised', before: unknown[] = [], checked = true, storage: Record<string, string[]> = {}) {
  vi.stubGlobal('scrollTo', vi.fn()); // jsdom lacks it; the router restores scroll
  records.length = 0;
  if (history === 'practised') records.push(earlier);
  records.push(...before);
  localStorage.clear();
  _resetSeen();
  clearAudioChecked();
  if (checked) setAudioChecked();
  if (history === 'seen') localStorage.setItem('tonic.seen.u1', JSON.stringify(['nk-keyboard', 'home-1-vs-5', 'home-hum', 'home-6-and-7']));
  for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, JSON.stringify(v));
  const root = createRootRoute();
  const app = createRoute({ getParentRoute: () => root, id: '_app' });
  const practice = createRoute({ getParentRoute: () => app, path: '/practice/$lessonId', component: Practice.options.component });
  const learn = createRoute({ getParentRoute: () => root, path: '/learn', component: () => 'learn page' });
  const session = createRoute({ getParentRoute: () => app, path: '/session', component: Session.options.component });
  const lesson = createRoute({ getParentRoute: () => root, path: '/learn/$lessonId', component: () => 'lesson page' });
  const today = createRoute({ getParentRoute: () => root, path: '/', component: () => 'today page' });
  const router = createRouter({
    routeTree: root.addChildren([app.addChildren([practice, session]), learn, lesson, today]),
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  render(
    <I18nProvider i18n={i18n}>
      <RouterProvider router={router as never} />
    </I18nProvider>,
  );
  await act(async () => {});
  return router;
}
const prompt = () => act(async () => void vi.advanceTimersByTime(10_000));
const settle = () => act(async () => void vi.advanceTimersByTime(400)); // taps right after answering are ignored
const proceed = () => fireEvent.pointerDown(screen.getByText('Tap anywhere to continue'), { button: 0 });

describe('practice screen', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('unknown lesson shows a way back to Learn', async () => {
    await open('/practice/nope');
    expect(await screen.findByText("We couldn't find that lesson.")).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Learn' })).toBeInTheDocument();
    expect(document.title).toBe('Not found · Tonic');
  });

  it('does not play the first question until the audio check is answered', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fake.play.mockClear();
    await open('/practice/home-1-vs-5', 'practised', [], false);
    await prompt();
    expect(fake.play).toHaveBeenCalledTimes(1); // only the check's own chord
    expect(fake.play.mock.calls[0]![0]).toHaveLength(4);
    await act(async () => void setAudioChecked());
    expect(fake.play).toHaveBeenCalledTimes(2);
    expect(fake.play.mock.calls[1]![0].length).toBeGreaterThan(16); // cadence plus prompt
  });

  it('plays a whole session through to the summary', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await open('/practice/home-1-vs-5');
    expect(screen.getByText('1/20')).toBeInTheDocument();
    expect(screen.queryByText(/Warm-up/)).toBeNull();
    for (let i = 0; i < 20; i++) {
      await prompt();
      fireEvent.pointerDown(screen.getByRole('button', { name: 'Degree 1' }), { button: 0 });
      expect(screen.getByRole('status')).toHaveTextContent(/Key: .+ major/);
      await settle();
      proceed();
    }
    expect(await screen.findByRole('heading', { name: 'Session complete' })).toBeInTheDocument();
    expect(records).toHaveLength(21); // the earlier attempt and this session's 20
    // One ability, home or fifth: every answer counts for it.
    expect(screen.getByText('Tell home from the fifth')).toBeInTheDocument();
    expect(screen.getAllByText(/right this session/)).toHaveLength(1);
    expect(await screen.findAllByRole('progressbar', { name: /^Towards mastery/ })).toHaveLength(1);
    // Every condition at once, each done or counted: nothing waits to be revealed.
    const lists = screen.getAllByRole('list', { name: /^To master / });
    expect(lists).toHaveLength(1);
    for (const c of [/20 answers/, /9 in 10 right/, /4 different keys/, /2 instruments/, /3 different days/]) expect(lists[0]).toHaveTextContent(c);
    expect(screen.getByRole('button', { name: 'Practise again' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Review the lesson' })).toHaveAttribute('href', '/learn/home-1-vs-5');
    // One ability, so no wrong pick counts against another; Practise again asks as many as this session, so no count.
    expect(screen.queryByText(/A wrong pick/)).toBeNull();
    expect(screen.queryByText(/Practise again asks/)).toBeNull();
  });

  // Pins the first question: a seed whose degree-1-vs-5 question has the wanted answer.
  const pinAnswer = (want: '1' | '5') => {
    const t = content.templates.find((x) => x.id === 'deg-1-5-major')!;
    let seed = 1;
    while (generateDegreeId(t.id, t.params as DegreeIdParams, seed).answer !== want) seed++;
    vi.spyOn(crypto, 'getRandomValues').mockImplementation(((a: Uint32Array) => ((a[0] = seed), a)) as never);
  };
  const line = { 1: '1 is home: nothing left to resolve.', 5: '5 falls straight down to home: open, then settled.' } as const;
  const answerWith = async (want: '1' | '5', tap: '1' | '5') => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    pinAnswer(want);
    await open('/practice/home-1-vs-5');
    await act(async () => void vi.advanceTimersByTime(10_000));
    fireEvent.pointerDown(screen.getByRole('button', { name: `Degree ${tap}` }), { button: 0 });
    return screen.getByRole('status');
  };

  it.each(['1', '5'] as const)('explains a correct answer on degree %s', async (d) => {
    const status = await answerWith(d, d);
    expect(status).toHaveTextContent('Correct');
    expect(status).toHaveTextContent(line[d]);
  });

  it.each([['5', '1'], ['1', '5']] as const)('after a wrong tap names the right answer %s and explains it', async (answer, tap) => {
    const status = await answerWith(answer, tap);
    expect(status).toHaveTextContent(`Not quite: it was ${answer}`);
    expect(status).toHaveTextContent(line[answer]);
    // The badge leads with the right degree, not the pick (whose note sounds first).
    expect(screen.getByRole('img', { name: `Degree ${answer}` })).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: `Degree ${tap}` })).toBeNull();
  });

  it('today\'s session with nothing taught yet goes to the first lesson, never an empty player', async () => {
    const router = await open('/session', 'new');
    expect(await screen.findByText('lesson page')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/learn/nk-keyboard');
  });

  it('today\'s session sends a lesson read but never practised to its page, for the warm-up', async () => {
    const router = await open('/session', 'seen');
    expect(await screen.findByText('lesson page')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/learn/nk-keyboard');
  });

  it('today\'s session plays a practised lesson and leads back to Today', async () => {
    await open('/session', 'new', [{ ...earlier, templateId: 'name-naturals', skillIds: ['notes.naturals'], key: null, timbre: null }]);
    expect(screen.getByText('1/20')).toBeInTheDocument();
    expect(screen.queryByText(/Warm-up/)).toBeNull();
    expect(screen.getByRole('link', { name: 'End practice' })).toHaveAttribute('href', '/');
  });

  // Earlier attempts at degree 1: `n` of them, the last `right` correct, over four keys and two timbres.
  const past = (n: number, right: number) =>
    Array.from({ length: n }, (_, i) => ({
      ...earlier,
      key: ['C:major', 'G:major', 'D:major', 'A:major'][i % 4]!,
      timbre: i % 4 < 2 ? 'piano' : 'synth',
      correct: i >= n - right,
      clientTs: new Date(1_700_000_000_000 + i * 1000).toISOString(),
    }));
  // Every question is degree 1, each from a different seed (so keys and timbres vary).
  const onlyHome = () => {
    const t = content.templates.find((x) => x.id === 'deg-1-5-major')!;
    let seed = 0;
    vi.spyOn(crypto, 'getRandomValues').mockImplementation(((a: Uint32Array) => {
      while (generateDegreeId(t.id, t.params as DegreeIdParams, ++seed).answer !== '1');
      return ((a[0] = seed), a);
    }) as never);
  };
  const playAllHome = async () => {
    for (let i = 0; i < 20; i++) {
      await prompt();
      fireEvent.pointerDown(screen.getByRole('button', { name: 'Degree 1' }), { button: 0 });
      await settle();
      proceed();
    }
  };

  it('the summary says how much a skill improved', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    onlyHome();
    await open('/practice/home-1-vs-5', 'practised', past(10, 3));
    await playAllHome();
    expect(await screen.findByText(/Up from \d+% to \d+%/)).toBeInTheDocument();
  });

  it('a strong session brings in other instruments partway, so it can meet the two instruments mastery needs', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    onlyHome();
    // Under 80% at the start, the skill starts on piano: 15 earlier piano answers, 10 of them right.
    fake.play.mockClear();
    await open('/practice/home-1-vs-5', 'practised', past(15, 10).map((a) => ({ ...a, timbre: 'piano' })));
    await playAllHome();
    // Each question's prompt is a play() with the cadence (16+ notes); the feedback's are shorter.
    const timbres = fake.play.mock.calls.filter(([es]) => es.length >= 16).map((c) => (c as unknown[])[1]);
    expect(timbres.slice(0, 10).every((t) => t === 'piano')).toBe(true); // 10 answers this session before it opens up
    expect(timbres.slice(10).some((t) => t !== 'piano')).toBe(true);
    expect(timbres).toHaveLength(20);
    expect(await screen.findByRole('heading', { name: 'Session complete' })).toBeInTheDocument();
    expect(screen.queryByText(/another sound/)).toBeNull();
    // 20 of 20 with other instruments from the 11th: the checklist ticks them.
    expect(await screen.findByRole('list', { name: /^To master / })).toHaveTextContent(/Done: 2 instruments/);
  });

  it('a skill passed in one day says how many days it has, not "Mastered"', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(Date.UTC(2026, 11, 10, 12));
    onlyHome();
    // The fixture's one answer from 2023 is a day; this morning's answers and the session make the second.
    const morning = past(20, 20).map((a, i) => ({ ...a, clientTs: new Date(Date.UTC(2026, 11, 10, 9, 0, i)).toISOString() }));
    await open('/practice/home-1-vs-5', 'practised', morning);
    await playAllHome();
    const list = await screen.findByRole('list', { name: /^To master / });
    expect(list).toHaveTextContent(/To do: 3 different days: 2 so far ?Today counts\. Come back on another day; any day will do\./);
    expect(screen.queryByText('Mastered')).toBeNull();
    expect(screen.queryByText('New skill mastered!')).toBeNull();
  });

  it('the summary says when a mastered skill is next reviewed', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    onlyHome();
    await open('/practice/home-1-vs-5', 'practised', past(20, 20));
    await playAllHome();
    expect(await screen.findByText('Next review in 3 days')).toBeInTheDocument();
    expect(screen.queryByText(/A wrong pick/)).toBeNull(); // every pick right: nothing counted elsewhere
    expect(screen.queryByText(/Up from/)).toBeNull();
    expect(screen.getByRole('link', { name: 'Back to Learn' })).toBeInTheDocument();
  });

  it('once the lesson is done, the summary offers the next lesson first', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    onlyHome();
    await open('/practice/home-1-vs-5', 'practised', past(20, 20));
    await playAllHome();
    const next = await screen.findByRole('link', { name: /^Next lesson: / });
    expect(next).toHaveAttribute('href', '/learn/nk-keyboard'); // the first lesson not done: Notes & keyboard comes first
    expect(next.className).toContain('bg-accent');
  });

  it('an unread lesson opened directly goes to the lesson page', async () => {
    const router = await open('/practice/home-1-vs-5', 'new');
    expect(await screen.findByText('lesson page')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/learn/home-1-vs-5');
  });

  it('a first visit warms up (unscored), then the full scored session, long enough to pass', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    // Hold animation frames: with real time advancing, a slow runner could otherwise fill the region before we look.
    const frames: FrameRequestCallback[] = [];
    const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => (frames.push(cb), frames.length));
    await open('/practice/home-1-vs-5', 'seen');
    expect(screen.getByText("Warm-up · doesn't count")).toBeInTheDocument();
    // The first degree-id ever: its guided warm-up can't be skipped.
    expect(screen.queryByRole('button', { name: 'Skip warm-up' })).toBeNull();
    // The live region exists empty first: text that arrives with its region is usually not announced.
    const coach = document.querySelector('[aria-live="polite"]');
    expect(coach).toBeEmptyDOMElement();
    raf.mockRestore();
    await act(async () => frames.splice(0).forEach((cb) => cb(performance.now())));
    expect(coach).toHaveTextContent('These chords set the key. Then one note plays.');
    for (let i = 0; i < 5; i++) {
      await prompt();
      if (i === 0)
        expect(screen.getByText(/^Tap home \(1\) or the fifth \(5\) to hear it, then Check\./)).toHaveAttribute('aria-live', 'polite');
      else expect(screen.queryByText(/Tap an answer to hear it/)).toBeNull();
      const one = screen.getByRole('button', { name: 'Degree 1' });
      const check = screen.getByRole('button', { name: 'Check' });
      expect(check).toBeDisabled();
      expect(check.className).not.toContain('bg-accent');
      fireEvent.pointerDown(one, { button: 0 });
      expect(one).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByRole('status')).toHaveTextContent('Which degree was it?'); // a tap only previews
      // Check turns primary once something is selected; Space checks as Enter does, even over the answer button.
      expect(check.className).toContain('bg-accent');
      if (i === 1) {
        const before = fake.play.mock.calls.length;
        fireEvent.keyDown(one, { key: ' ' });
        // Checked, not replayed: no new call carries the cadence again.
        expect(fake.play.mock.calls.slice(before).some(([es]) => es.length >= 16)).toBe(false);
        // Continue mounts fresh and takes focus from the (now aria-disabled) pick.
        expect(screen.getByRole('button', { name: /^Tap anywhere to continue/ })).toHaveFocus();
      } else fireEvent.click(check);
      expect(screen.getByRole('status')).toHaveTextContent(/Key: .+ major/);
      await settle();
      proceed();
    }
    expect(screen.getByRole('button', { name: 'Start' })).toHaveAccessibleDescription('Warm-up done. Next: 20 questions that count.');
    await act(async () => {});
    expect(records).toHaveLength(0);
    expect(JSON.parse(localStorage.getItem('tonic.warmedUp.u1')!)).toEqual(['home-1-vs-5']); // not offered again
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(screen.getByText('1/20')).toBeInTheDocument();
    expect(screen.queryByText(/Warm-up/)).toBeNull();
    // The scored run answers on tap and writes to the log.
    await prompt();
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Degree 1' }), { button: 0 });
    await act(async () => {});
    expect(records).toHaveLength(1);
  });

  const lastPlay = () => fake.play.mock.calls.at(-1)![0];
  const humOne = async (grade: string) => {
    await prompt();
    expect(lastPlay()).toHaveLength(16); // the cadence only: the target waits for Reveal
    expect(screen.queryByRole('button', { name: 'Nailed it' })).toBeNull();
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Replay' }), { button: 0 });
    expect(lastPlay()).toHaveLength(16);
    fireEvent.click(screen.getByRole('button', { name: 'Reveal' }));
    expect(lastPlay()).toHaveLength(1);
    expect(lastPlay()[0]!.time).toBeCloseTo(2.35); // after the cadence (still sounding at the fake clock's 0), not over it
    // The second tap of a double tap on Reveal lands on a grade: ignored, the target is still to be heard.
    fireEvent.pointerDown(screen.getByRole('button', { name: grade }), { button: 0 });
    expect(screen.getByRole('button', { name: grade })).toBeInTheDocument();
    expect(screen.queryByText('Tap anywhere to continue')).toBeNull();
    await settle();
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Replay' }), { button: 0 });
    expect(lastPlay()).toHaveLength(17); // after Reveal: cadence and target
    fireEvent.pointerDown(screen.getByRole('button', { name: grade }), { button: 0 });
    expect(screen.getByRole('status')).toHaveTextContent(grade === 'Nailed it' ? /Nailed it: that was degree [1-7]\./ : /next time, hum/);
    await settle();
    proceed();
  };

  it('hum: a scored run plays the cadence, reveals on request and logs self-grades', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fake.play.mockClear();
    await open('/practice/home-hum', 'new', [{ ...earlier, templateId: 'hum-1-3-5' }]);
    expect(screen.getByText('1/10')).toBeInTheDocument();
    for (let i = 0; i < 10; i++) await humOne(i % 2 ? 'Missed' : 'Nailed it');
    expect(await screen.findByRole('heading', { name: 'Session complete' })).toBeInTheDocument();
    const mine = (records as { templateId: string; correct: unknown; selfGrade: unknown; answer: string }[]).slice(1);
    expect(mine).toHaveLength(10);
    for (const [i, r] of mine.entries()) expect(r).toMatchObject({ correct: null, selfGrade: i % 2 ? 'missed' : 'nailed', answer: i % 2 ? 'missed' : 'nailed' });
    expect(screen.getAllByText(/^Hummed \d+: \d+ nailed, 0 close$/).length).toBeGreaterThan(0);
  });

  it('hum: the warm-up explains humming and self-grading, and logs nothing', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await open('/practice/home-hum', 'seen');
    expect(screen.getByText("Warm-up · doesn't count")).toBeInTheDocument();
    await prompt();
    expect(screen.getByText(/grade yourself honestly/)).toHaveTextContent(/Use the keyboard instead/);
    for (let i = 0; i < 5; i++) await humOne('Close');
    await act(async () => {});
    expect(records).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Start' })).toBeInTheDocument();
  });

  it('a warm-up guides the first question of each template: the hum one in degrees 6 and 7', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await open('/practice/home-6-and-7', 'seen');
    await prompt();
    expect(screen.getByText(/^Tap home \(1\)/)).toHaveAttribute('aria-live', 'polite');
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Degree 1' }), { button: 0 });
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    await settle();
    proceed();
    await prompt();
    expect(screen.getByText(/grade yourself honestly/)).toHaveAttribute('aria-live', 'polite');
  });

  it('a warm-up left midway resumes at its question, and forgets where once finished', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await open('/practice/home-1-vs-5', 'seen');
    const answerOne = async () => {
      await prompt();
      fireEvent.pointerDown(screen.getByRole('button', { name: 'Degree 1' }), { button: 0 });
      fireEvent.click(screen.getByRole('button', { name: 'Check' }));
      await settle();
      proceed();
    };
    await answerOne();
    await prompt();
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Degree 1' }), { button: 0 });
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    // Answered, still in its feedback: resuming starts at the next question, not this one again.
    expect(JSON.parse(localStorage.getItem('tonic.warmUpAt.u1')!)).toEqual({ 'home-1-vs-5': 2 });
    cleanup();
    fake.play.mockClear();
    const kept = localStorage.getItem('tonic.warmUpAt.u1')!;
    await open('/practice/home-1-vs-5', 'seen', [], true, { 'tonic.warmUpAt.u1': JSON.parse(kept) as never });
    expect(screen.getByText("Warm-up · doesn't count")).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Progress' })).toHaveAttribute('aria-valuenow', '2');
    await prompt();
    expect(fake.play.mock.calls[0]![0].length).toBeGreaterThan(16); // the resumed question sets its key again
    for (let i = 2; i < 5; i++) await answerOne();
    expect(screen.getByRole('button', { name: 'Start' })).toHaveAccessibleDescription('Warm-up done. Next: 20 questions that count.');
    await act(async () => {});
    expect(JSON.parse(localStorage.getItem('tonic.warmUpAt.u1')!)).toEqual({});
  });

  it('after the warm-up, a two-exercise lesson asks its full session, as the warm-up said', async () => {
    await open('/practice/nk-higher-lower', 'new', [], true, { 'tonic.seen.u1': ['nk-higher-lower'], 'tonic.warmedUp.u1': ['nk-higher-lower'] });
    expect(screen.getByText('1/20')).toBeInTheDocument(); // 10 of each: enough to pass, not 10 in all
  });

  it('a lesson already practised forgets a warm-up position left over', async () => {
    await open('/practice/home-1-vs-5', 'practised', [], true, { 'tonic.warmUpAt.u1': { 'home-1-vs-5': 3, other: 1 } as never });
    expect(screen.queryByText(/Warm-up/)).toBeNull();
    expect(JSON.parse(localStorage.getItem('tonic.warmUpAt.u1')!)).toEqual({ other: 1 });
  });

  it('Esc leaves the player as ✕ does, but not from a text field', async () => {
    const router = await open('/practice/home-1-vs-5');
    const field = document.body.appendChild(document.createElement('input'));
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(router.state.location.pathname).toBe('/practice/home-1-vs-5');
    field.remove();
    expect(screen.getByRole('link', { name: 'End practice' })).toHaveAttribute('aria-keyshortcuts', 'Escape');
    await act(async () => void fireEvent.keyDown(document.body, { key: 'Escape' }));
    expect(router.state.location.pathname).toBe('/learn');
  });

  it("names the tab after the lesson", async () => {
    await open('/practice/home-1-vs-5');
    expect(document.title).toBe(`${content.lessons.find((l) => l.id === 'home-1-vs-5')!.title} · Tonic`);
  });

  it('under half right, Review the lesson leads the summary; otherwise Practise again does', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const run = async (want: '1' | '5') => {
      pinAnswer(want); // every question the same: answered 1, all right or all wrong
      await open('/practice/home-1-vs-5');
      for (let i = 0; i < 20; i++) {
        await prompt();
        fireEvent.pointerDown(screen.getByRole('button', { name: 'Degree 1' }), { button: 0 });
        await settle();
        proceed();
      }
      await screen.findByRole('heading', { name: 'Session complete' });
      await act(async () => {});
    };
    await run('5');
    const review = screen.getByRole('link', { name: 'Review the lesson' });
    expect(review.className).toContain('bg-accent');
    expect(screen.getByRole('button', { name: 'Practise again' }).className).not.toContain('bg-accent');
    expect(review.compareDocumentPosition(screen.getByRole('button', { name: 'Practise again' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    cleanup();
    vi.restoreAllMocks();
    await run('1');
    expect(screen.getByRole('link', { name: 'Review the lesson' }).className).not.toContain('bg-accent');
    expect(screen.getByRole('button', { name: 'Practise again' }).className).toContain('bg-accent');
  });

  it('a finished warm-up is remembered: the lesson opens on the scored questions', async () => {
    await open('/practice/home-1-vs-5', 'seen', [], true, { 'tonic.warmedUp.u1': ['home-1-vs-5'] });
    expect(screen.getByText('1/20')).toBeInTheDocument();
    expect(screen.queryByText(/Warm-up/)).toBeNull();
  });

  it('a warm-up of a kind practised before can be skipped, and is then remembered', async () => {
    await open('/practice/nk-accidentals', 'new', [{ ...earlier, templateId: 'name-naturals', skillIds: ['notes.naturals'], key: '-' }], true, { 'tonic.seen.u1': ['nk-accidentals'] });
    expect(screen.getByText("Warm-up · doesn't count")).toBeInTheDocument(); // the cue stays
    fireEvent.click(screen.getByRole('button', { name: 'Skip warm-up' }));
    expect(screen.getByText('1/20')).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('tonic.warmedUp.u1')!)).toEqual(['nk-accidentals']);
  });

  it('cadences keep their own guided first question after the loops: no skip', async () => {
    await open('/practice/chords-cadences', 'new', [{ ...earlier, templateId: 'prog-loops-3', skillIds: ['progression.axis'] }], true, { 'tonic.seen.u1': ['chords-cadences'] });
    expect(screen.getByText("Warm-up · doesn't count")).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Skip warm-up' })).toBeNull();
  });

  it('a Song lab attempt or a removed template in the log doesn\'t break the warm-up', async () => {
    const odd = [
      { ...earlier, templateId: 'song-find-key', skillIds: ['song.tonic'] },
      { ...earlier, templateId: 'no-such-template' },
    ];
    await open('/practice/home-1-vs-5', 'seen', odd);
    expect(screen.getByText("Warm-up · doesn't count")).toBeInTheDocument();
    expect(guide('song-find-key')).toBeNull();
  });

  it('every template has a guide, the same whatever the seed; the progression sets each have their own', () => {
    for (const t of content.templates) expect(guide(t.id)).toMatch(/\S/);
    // The guide is the first-question lines; no template's lines depend on the question drawn.
    for (const t of content.templates) {
      const lines = (seed: number) => {
        const q = generate(t, seed);
        return JSON.stringify(COACH[q.kind].first(q, !!SOUND[q.kind]?.preview));
      };
      expect(lines(2), t.id).toBe(lines(3));
    }
    expect(new Set(['prog-loops-3', 'prog-cadences', 'prog-borrowed'].map(guide)).size).toBe(3);
    expect(guide('name-naturals')).toBe(guide('name-accidentals'));
  });

  it('a guided line already said in the run isn\'t said again by another template', () => {
    const at = (templateId: string, earlierTemplates: string[], firstOfTemplate = true) =>
      guidedHere({ question: { templateId } as never, earlierTemplates, firstOfTemplate });
    expect(guide('hum-1-3-5')).toBe(guide('hum-all-major'));
    expect(at('hum-all-major', ['hum-1-3-5'])).toBe(false);
    expect(at('hum-all-major', ['deg-all-major'])).toBe(true);
    expect(at('hum-all-major', [], false)).toBe(false);
  });

  it('the bass warm-up keeps its guided first question even after melody degrees: no skip', async () => {
    await open('/practice/home-bass', 'new', [earlier], true, { 'tonic.seen.u1': ['home-bass'] });
    expect(screen.getByText("Warm-up · doesn't count")).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Skip warm-up' })).toBeNull();
  });

  it('naming keys needs no sound: no gate or audio check before it', async () => {
    await open('/practice/nk-keyboard', 'seen', [], false);
    expect(await screen.findByText('Which note has the dot?')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Did you hear a chord?' })).toBeNull();
  });
});
