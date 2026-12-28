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
const sound = vi.hoisted(() => ({ state: 'ready' }));
vi.mock('../src/lib/audio', () => ({ audio: fake, useAudioState: () => sound.state }));
// `pull()` stands in for a sync pull landing: listeners re-read the log.
const listeners = vi.hoisted(() => new Set<() => void>());
const log = vi.hoisted(() => ({
  add: async (a: unknown) => void records.push(a),
  all: async () => [...records],
  subscribe: (fn: () => void) => (listeners.add(fn), () => void listeners.delete(fn)),
}));
const pull = (more: unknown[]) => act(async () => {
  records.push(...more);
  listeners.forEach((fn) => fn());
});
const sync = vi.hoisted(() => ({ pulled: true }));
vi.mock('../src/components/Shell', () => ({ useAttemptLog: () => log, useFirstPull: () => sync.pulled }));
vi.mock('../src/lib/auth', () => ({ useSession: () => ({ data: { user: { id: 'u1' } } }) }));

import { I18nProvider } from '@lingui/react';
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { i18n } from '../src/i18n';
import { clearAudioChecked, setAudioChecked } from '../src/lib/audioCheck';
import { generate, generateDegreeId, type DegreeIdParams } from '@tonic/engine';
import { COACH, SOUND } from '../src/exercises/registry';
import { content } from '../src/practice/usePracticeSession';
import { lessonProgress, runsOf } from '../src/progress/lessonProgress';
import { _resetSeen } from '../src/progress/seen';
import { Route as Check } from '../src/routes/check';
import { guide, guidedHere, Route as Practice } from '../src/routes/practice';

// A lesson already practised (one full practice round of home-1-vs-5), or only read (seen), or neither.
const earlier = {
  templateId: 'deg-1-5-major',
  skillIds: ['home.1-vs-5'],
  key: 'C:major',
  timbre: 'piano',
  correct: true,
  selfGrade: null,
  clientTs: new Date(1_700_000_000_000).toISOString(),
};
/** One run of a lesson, `right` of its `n` answers right, ending `daysAgo` days before now. */
const run = (lesson: string, templateId: string, { kind = 'practice', n = 10, right = n, daysAgo = 0 }: { kind?: string; n?: number; right?: number; daysAgo?: number } = {}, id = `${lesson}-${kind}-${daysAgo}`) =>
  Array.from({ length: n }, (_, i) => ({
    ...earlier,
    id: `${id}-${String(i).padStart(2, '0')}`,
    templateId,
    params: { run: id, runKind: kind, lesson, runSize: n },
    correct: i < right,
    clientTs: new Date(Date.now() - daysAgo * 86_400_000 - (n - i) * 1000).toISOString(),
  }));
async function open(path: string, history: 'practised' | 'seen' | 'new' = 'practised', before: unknown[] = [], checked = true, storage: Record<string, string[]> = {}) {
  vi.stubGlobal('scrollTo', vi.fn()); // jsdom lacks it; the router restores scroll
  records.length = 0;
  if (history === 'practised') records.push(...run('home-1-vs-5', 'deg-1-5-major'));
  records.push(...before);
  localStorage.clear();
  _resetSeen();
  clearAudioChecked();
  if (checked) setAudioChecked();
  if (history === 'seen') localStorage.setItem('tonic.seen.u1', JSON.stringify(['nk-keyboard', 'nk-higher-lower', 'home-1-vs-5', 'home-hum', 'home-6-and-7']));
  for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, JSON.stringify(v));
  const root = createRootRoute();
  const app = createRoute({ getParentRoute: () => root, id: '_app' });
  const practice = createRoute({ getParentRoute: () => app, path: '/practice/$lessonId', component: Practice.options.component });
  const learn = createRoute({ getParentRoute: () => root, path: '/learn', component: () => 'learn page' });
  const check = createRoute({ getParentRoute: () => app, path: '/test/$lessonId', component: Check.options.component });
  const lesson = createRoute({ getParentRoute: () => root, path: '/learn/$lessonId', component: () => 'lesson page' });
  const today = createRoute({ getParentRoute: () => root, path: '/', component: () => 'today page' });
  const router = createRouter({
    routeTree: root.addChildren([app.addChildren([practice, check]), learn, lesson, today]),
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
    sound.state = 'ready';
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it.each(['practice', 'test'])('a %s says it is loading while the first pull takes its time', async (page) => {
    sync.pulled = false;
    vi.useFakeTimers();
    try {
      await open(`/${page}/home-1-vs-5`);
      act(() => vi.advanceTimersByTime(500));
      expect(screen.getByRole('status')).toHaveTextContent('Loading…');
    } finally {
      sync.pulled = true;
      vi.useRealTimers();
    }
  });

  it('unknown lesson shows a way back to Learn', async () => {
    await open('/practice/nope');
    expect(await screen.findByRole('heading', { level: 1, name: "We couldn't find that lesson." })).toBeInTheDocument();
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

  it('hum: a round plays the cadence, reveals on request, logs self-grades, and one round finishes a hum-only lesson', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fake.play.mockClear();
    await open('/practice/home-hum', 'new', [{ ...earlier, templateId: 'hum-1-3-5', params: { run: 'p0', runKind: 'practice', lesson: 'home-hum', runSize: 10 } }]);
    expect(screen.getByText('Practice · 1/10')).toBeInTheDocument();
    for (let i = 0; i < 10; i++) await humOne(i % 2 ? 'Missed' : 'Nailed it');
    expect(await screen.findByRole('heading', { name: 'Lesson done.' })).toHaveFocus();
    const mine = (records as { templateId: string; correct: unknown; selfGrade: unknown; answer: string }[]).slice(1);
    expect(mine).toHaveLength(10);
    for (const [i, r] of mine.entries()) expect(r).toMatchObject({ correct: null, selfGrade: i % 2 ? 'missed' : 'nailed', answer: i % 2 ? 'missed' : 'nailed' });
    expect(screen.getByRole('link', { name: 'Next lesson: The major scale and keys' })).toHaveAttribute('href', '/learn/home-major-scale');
  });

  it("once a hum's target is revealed, the guide no longer says to tap Reveal", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await open('/practice/home-hum', 'seen');
    await prompt();
    expect(screen.getByText(/then tap Reveal to hear it/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reveal' }));
    expect(screen.queryByText(/then tap Reveal/)).toBeNull();
    expect(screen.getByText('Grade yourself honestly.')).toHaveAttribute('aria-live', 'polite');
  });

  it('a prompt area too tall for its space is a tab stop, so keys can scroll it', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await open('/practice/home-1-vs-5', 'seen');
    const area = () => screen.getByRole('status').parentElement!;
    expect(area()).not.toHaveAttribute('tabindex');
    const client = vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(100);
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(400);
    await prompt();
    expect(area()).toHaveAttribute('tabindex', '0');
    client.mockReturnValue(400);
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Degree 1' }), { button: 0 });
    expect(area()).not.toHaveAttribute('tabindex');
  });

  it('a hum-only lesson has no test: its test route opens the lesson page', async () => {
    const router = await open('/test/home-hum', 'seen');
    expect(await screen.findByText('lesson page')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/learn/home-hum');
  });

  // Every Higher or lower question asks "higher" (both templates), each from a different seed.
  const onlyHigher = () => {
    const ts = ['compare-wide', 'compare-close'].map((id) => content.templates.find((x) => x.id === id)!);
    let seed = 0;
    vi.spyOn(crypto, 'getRandomValues').mockImplementation(((a: Uint32Array) => {
      while (ts.some((t) => generate(t, ++seed).answer !== 'higher'));
      return ((a[0] = seed), a);
    }) as never);
  };
  /** Answers `n` questions, the ones in `wrong` with Lower (wrong), the rest Higher. */
  const answerHigher = async (n: number, wrong: number[] = []) => {
    for (let i = 0; i < n; i++) {
      await prompt();
      fireEvent.pointerDown(screen.getByRole('button', { name: wrong.includes(i) ? 'Lower' : 'Higher' }), { button: 0 });
      await settle();
      proceed();
    }
    await act(async () => {});
  };
  const coachRegion = () => document.querySelector('[aria-live="polite"]');

  it('Enter continues while the clicked answer still has the focus', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    onlyHigher();
    await open('/test/nk-higher-lower', 'seen');
    await prompt();
    const higher = screen.getByRole('button', { name: 'Higher' });
    fireEvent.pointerDown(higher, { button: 0 });
    higher.focus(); // what the browser does next, after the continue button took it
    await settle();
    fireEvent.keyDown(higher, { key: 'Enter' });
    expect(await screen.findByText('Test · 2/20')).toBeInTheDocument();
    expect(higher).not.toHaveFocus(); // or a second Enter would answer question 2 with it
  });

  it('the first practice round is guided and 10 long, logged as a practice run', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await open('/practice/home-1-vs-5', 'seen');
    expect(screen.getByText('Practice · 1/10')).toBeInTheDocument();
    expect(screen.queryByText(/doesn't count/)).toBeNull();
    await prompt();
    expect(screen.getByText(/^Tap home \(1\) or the fifth \(5\) to hear it, then Check\./)).toHaveAttribute('aria-live', 'polite');
    // A tap previews; Check commits.
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Degree 1' }), { button: 0 });
    expect(screen.getByRole('status')).toHaveTextContent('Which degree was it?');
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    await act(async () => {});
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ params: { runKind: 'practice', lesson: 'home-1-vs-5', runSize: 10 } });
  });

  it('a later round is plain: no coach line, a tap answers', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await open('/practice/home-1-vs-5');
    expect(screen.getByText('Practice · 1/10')).toBeInTheDocument();
    expect(coachRegion()).toBeNull();
    await prompt();
    expect(screen.queryByRole('button', { name: 'Check' })).toBeNull();
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Degree 1' }), { button: 0 });
    expect(screen.getByRole('status')).toHaveTextContent(/Correct|Not quite/);
  });

  it('a round with 9 of the last 10 right says the test is ready (a piano-only lesson)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    onlyHigher();
    await open('/practice/nk-higher-lower', 'seen');
    await answerHigher(10, [4]);
    expect(await screen.findByRole('heading', { name: '9 of 10 right.' })).toHaveFocus();
    expect(screen.getByText('Ready for the test? 9 of your last 10 right.')).toBeInTheDocument();
    const take = screen.getByRole('link', { name: 'Take the test' });
    expect(take).toHaveAttribute('href', '/test/nk-higher-lower');
    expect(take.className).toContain('bg-accent');
    const again = screen.getByRole('button', { name: 'Practise again' });
    expect(again.className).not.toContain('bg-accent');
    // Practise again: a new round, plain now.
    fireEvent.click(again);
    expect(screen.getByText('Practice · 1/10')).toBeInTheDocument();
    expect(coachRegion()).toBeNull();
  });

  it('a round under 9 in 10 leads with Practise again; the test stays open', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    onlyHigher();
    await open('/practice/nk-higher-lower', 'seen');
    await answerHigher(10, [1, 4, 7]);
    expect(await screen.findByRole('heading', { name: '7 of 10 right.' })).toBeInTheDocument();
    expect(screen.getByText('The test needs 9 in 10. Your last 10: 7 right.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Practise again' }).className).toContain('bg-accent');
    expect(screen.getByRole('link', { name: 'Take the test anyway' })).toHaveAttribute('href', '/test/nk-higher-lower');
  });

  it('a test asks 20 with no coach line, and passing at 18 opens the next lesson', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    onlyHigher();
    await open('/test/nk-higher-lower', 'seen');
    expect(screen.getByText('Test · 1/20')).toBeInTheDocument();
    expect(coachRegion()).toBeNull();
    await answerHigher(20, [3, 11]);
    expect(await screen.findByRole('heading', { name: 'Passed: 18 of 20.' })).toHaveFocus();
    expect(screen.getByRole('link', { name: 'Next lesson: Half steps and whole steps' })).toHaveAttribute('href', '/learn/nk-steps');
    expect(screen.getByText('Next lesson open: Half steps and whole steps. Re-test from tomorrow.')).toBeInTheDocument();
    expect(records.every((r) => (r as { params: { runKind: string } }).params.runKind === 'test')).toBe(true);
  });

  it('a failed test names what was missed most and leads with Practise', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    onlyHigher();
    await open('/test/nk-higher-lower', 'seen');
    await answerHigher(20, [0, 5, 9]);
    expect(await screen.findByRole('heading', { name: '17 of 20: it needs 18.' })).toHaveFocus();
    expect(screen.getByText(/^Missed most:/)).toHaveTextContent('Missed most: higher (3 times)');
    const practise = screen.getByRole('link', { name: 'Practise' });
    expect(practise).toHaveAttribute('href', '/practice/nk-higher-lower');
    expect(practise.className).toContain('bg-accent');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByText('Test · 1/20')).toBeInTheDocument();
  });

  // The last tap must not also focus or click something on the result screen that takes the player's place.
  it('only the tap that ends a round is kept off the result screen', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    onlyHigher();
    await open('/practice/nk-higher-lower', 'seen');
    await answerHigher(8);
    for (const last of [false, true]) {
      await prompt();
      fireEvent.pointerDown(screen.getByRole('button', { name: 'Higher' }), { button: 0 });
      await settle();
      const target = screen.getByText('Tap anywhere to continue');
      expect(fireEvent.pointerDown(target, { button: 0 })).toBe(!last); // false: default prevented, so no mousedown
      expect(fireEvent.touchEnd(target)).toBe(!last); // and no click
    }
    expect(await screen.findByRole('heading', { name: '10 of 10 right.' })).toHaveFocus();
  });

  // iOS resumes sound on the click after the touch, so that click must come through.
  it('sound paused over the last feedback: the tap to resume is not cancelled', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    onlyHigher();
    await open('/practice/nk-higher-lower', 'seen');
    await answerHigher(9);
    await prompt();
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Higher' }), { button: 0 });
    sound.state = 'interrupted';
    await settle();
    await pull([]);
    const resume = screen.getByRole('button', { name: /Sound paused/ });
    expect(fireEvent.pointerDown(resume, { button: 0 })).toBe(true); // true: default not prevented
    expect(fireEvent.touchEnd(resume)).toBe(true);
  });

  it('the tab bar is away during a run and back at its end', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    onlyHigher();
    await open('/practice/nk-higher-lower', 'seen');
    expect(screen.queryByRole('navigation', { name: 'Main' })).toBeNull();
    await answerHigher(10);
    expect(await screen.findByRole('navigation', { name: 'Main' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Today' })).toHaveAttribute('href', '/');
  });

  it('a re-test, once due, asks 10', async () => {
    await open('/test/nk-higher-lower', 'seen', run('nk-higher-lower', 'compare-wide', { kind: 'test', n: 20, daysAgo: 2 }));
    expect(screen.getByText('Re-test · 1/10')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'End re-test' })).toHaveAttribute('href', '/learn');
  });

  it('a skipped-ahead course\'s lesson, never opened, takes its due re-test', async () => {
    const out = Array.from({ length: 20 }, (_, i) => ({
      ...earlier, id: `out-${String(i).padStart(2, '0')}`, templateId: 'compare-wide', skillIds: ['compare.higher'], params: { testOut: 'out-1' },
      clientTs: new Date(Date.now() - 2 * 86_400_000 - (20 - i) * 1000).toISOString(),
    }));
    const router = await open('/test/nk-higher-lower', 'new', out);
    expect(router.state.location.pathname).toBe('/test/nk-higher-lower');
    expect(screen.getByText('Re-test · 1/10')).toBeInTheDocument();
  });

  it('a pull landing before the first answer re-decides the test: passed elsewhere, nothing is due', async () => {
    await open('/test/nk-higher-lower', 'seen');
    expect(screen.getByText('Test · 1/20')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'End test' })).toBeInTheDocument();
    await pull(run('nk-higher-lower', 'compare-wide', { kind: 'test', n: 20 }));
    expect(screen.getByRole('heading', { name: /^Passed\. Re-test opens on \w+day\.$/ })).toBeInTheDocument();
  });

  it('after the first answer, a pull no longer changes the run', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    onlyHigher();
    await open('/test/nk-higher-lower', 'seen');
    await answerHigher(1);
    await pull(run('nk-higher-lower', 'compare-wide', { kind: 'test', n: 20 }, 'elsewhere'));
    expect(screen.getByText('Test · 2/20')).toBeInTheDocument();
  });

  it('a pull landing before a first round\'s first answer re-decides its guidance', async () => {
    await open('/practice/home-1-vs-5', 'seen');
    expect(screen.getByRole('link', { name: 'End practice' })).toBeInTheDocument();
    expect(coachRegion()).not.toBeNull();
    await pull(run('home-1-vs-5', 'deg-1-5-major'));
    expect(screen.getByText('Practice · 1/10')).toBeInTheDocument();
    await act(async () => {});
    expect(coachRegion()).toBeNull();
  });

  it('a practice round on a passed lesson with nothing due offers no test', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    onlyHigher();
    await open('/practice/nk-higher-lower', 'seen', run('nk-higher-lower', 'compare-wide', { kind: 'test', n: 20 }));
    await answerHigher(10);
    expect(await screen.findByRole('heading', { name: '10 of 10 right.' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^Take the/ })).toBeNull();
    expect(screen.queryByText(/Ready for the test/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Practise again' }).className).toContain('bg-accent');
  });

  it('a practice round on a lesson with a re-test due offers the re-test', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    onlyHigher();
    await open('/practice/nk-higher-lower', 'seen', run('nk-higher-lower', 'compare-wide', { kind: 'test', n: 20, daysAgo: 2 }));
    await answerHigher(10);
    expect(await screen.findByRole('link', { name: 'Take the re-test' })).toHaveAttribute('href', '/test/nk-higher-lower');
  });

  it('a passed lesson with nothing due runs no test: it says when the re-test opens', async () => {
    await open('/test/nk-higher-lower', 'seen', run('nk-higher-lower', 'compare-wide', { kind: 'test', n: 20 }));
    expect(screen.getByRole('heading', { name: /^Passed\. Re-test opens on \w+day\.$/ })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Learn' }).className).toContain('bg-accent');
    expect(screen.getByRole('link', { name: 'Practise' })).toHaveAttribute('href', '/practice/nk-higher-lower');
    expect(screen.getByRole('link', { name: 'Today' })).toHaveAttribute('href', '/');
    expect(screen.queryByText(/^Test ·/)).toBeNull();
    await act(async () => {});
    expect(records).toHaveLength(20); // only the earlier test's
  });

  it('a mastered lesson with no review due gives the date, as it can be weeks away', async () => {
    const L = 'nk-higher-lower', t = 'compare-wide';
    await open(`/test/${L}`, 'seen', [
      ...run(L, t, { kind: 'test', n: 20, daysAgo: 9 }), ...run(L, t, { kind: 'retest', daysAgo: 8 }), ...run(L, t, { kind: 'retest', daysAgo: 4 }),
    ]);
    const day = new Date();
    day.setDate(day.getDate() + 10); // 14 days after the last re-test
    const date = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'long' }).format(day);
    expect(screen.getByRole('heading', { name: `Passed. Next review on ${date}.` })).toBeInTheDocument();
  });

  it('an answer not saved: practice just says so; a test says it won\'t count', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    onlyHigher();
    await open('/practice/nk-higher-lower', 'seen');
    vi.spyOn(log, 'add').mockRejectedValue(new Error('full'));
    await answerHigher(1);
    expect(screen.getByRole('alert')).toHaveTextContent(/^Some answers couldn't be saved on this device\.$/);
    cleanup();
    await open('/test/nk-higher-lower', 'seen');
    await answerHigher(1);
    expect(screen.getByRole('alert')).toHaveTextContent("Some answers couldn't be saved on this device, so this run won't count.");
  });

  it('a test left midway is logged but never counts', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    onlyHigher();
    const router = await open('/test/nk-higher-lower', 'seen');
    await answerHigher(3);
    await act(async () => void fireEvent.keyDown(document.body, { key: 'Escape' }));
    expect(router.state.location.pathname).toBe('/learn');
    expect(records).toHaveLength(3);
    const runs = runsOf(records as never, 0);
    expect(runs).toMatchObject([{ kind: 'test', size: 20, complete: false, passed: false }]);
    const lesson = content.lessons.find((l) => l.id === 'nk-higher-lower')!;
    expect(lessonProgress(lesson, runs, records as never, new Set(), new Set(), 30_000).step).toBe('practising');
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

  it('naming keys needs no sound: no gate or audio check before it', async () => {
    await open('/practice/nk-keyboard', 'seen', [], false);
    expect(await screen.findByText('Which note has the dot?')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Did you hear a chord?' })).toBeNull();
  });
});
