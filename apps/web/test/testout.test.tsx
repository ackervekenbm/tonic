import { act, fireEvent, render, screen } from '@testing-library/react';
import { generateDegreeId, type DegreeIdParams, type NoteEvent } from '@tonic/engine';
import { AttemptRecord } from '@tonic/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';

// Audio clock fixed at 0: each play() ends after its events' length.
const fake = vi.hoisted(() => ({
  getState: () => 'ready',
  subscribe: () => () => {},
  unlock: async () => {},
  currentTime: () => 0,
  play: (es: NoteEvent[]) => ({ startsAt: 0, endsAt: Math.max(...es.map((e) => e.time + e.duration)), stop() {} }),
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
import { setAudioChecked } from '../src/lib/audioCheck';
import { content } from '../src/practice/usePracticeSession';
import { testedOutCourses } from '../src/progress/testOut';
import { Route as TestOut } from '../src/routes/testout';

async function open(path: string) {
  vi.stubGlobal('scrollTo', vi.fn());
  records.length = 0;
  setAudioChecked();
  const root = createRootRoute();
  const app = createRoute({ getParentRoute: () => root, id: '_app' });
  const testOut = createRoute({ getParentRoute: () => app, path: '/test-out/$courseId', component: TestOut.options.component });
  const learn = createRoute({ getParentRoute: () => root, path: '/learn', component: () => 'learn page' });
  const lesson = createRoute({ getParentRoute: () => root, path: '/learn/$lessonId', component: () => 'lesson page' });
  const router = createRouter({
    routeTree: root.addChildren([app.addChildren([testOut]), learn, lesson]),
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  render(
    <I18nProvider i18n={i18n}>
      <RouterProvider router={router as never} />
    </I18nProvider>,
  );
  await act(async () => {});
}
const prompt = () => act(async () => void vi.advanceTimersByTime(10_000));
const settle = () => act(async () => void vi.advanceTimersByTime(400));
const proceed = () => fireEvent.pointerDown(screen.getByText('Tap anywhere to continue'), { button: 0 });

// Every question gets the same seed, so every Finding home question asks degree `want`.
const pin = (want: '1' | '5') => {
  const ts = ['deg-1-5-major', 'deg-1-3-5-major'].map((id) => content.templates.find((x) => x.id === id)!);
  let seed = 1;
  while (ts.some((t) => generateDegreeId(t.id, t.params as DegreeIdParams, seed).answer !== want)) seed++;
  vi.spyOn(crypto, 'getRandomValues').mockImplementation(((a: Uint32Array) => ((a[0] = seed), a)) as never);
};

// Answers all 20 with Degree 1; the first (guided) question previews, then Check.
async function runThrough() {
  expect(screen.getByText(/^Already know this\? Answer 20 questions from this course\. Get 18 right/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Start' }));
  expect(screen.getByText('1/20')).toBeInTheDocument();
  for (let i = 0; i < 20; i++) {
    await prompt();
    if (i === 0) expect(screen.getByText(/Tap an answer to hear it, then Check\./)).toBeInTheDocument();
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Degree 1' }), { button: 0 });
    if (i === 0) fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    await settle();
    proceed();
  }
  await act(async () => {});
}

describe('test out', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('shows the intro, then 20 questions whose attempts carry one params.testOut; all right passes the course', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    pin('1');
    await open('/test-out/finding-home');
    expect(screen.getByRole('heading', { name: 'Finding home' })).toBeInTheDocument();
    await runThrough();
    expect(records).toHaveLength(20);
    const runs = new Set((records as AttemptRecord[]).map((a) => a.params.testOut));
    expect(runs.size).toBe(1);
    expect(typeof [...runs][0]).toBe('string');
    expect(AttemptRecord.safeParse(records[0]).success).toBe(true);
    expect(screen.getByText('Passed: Finding home is done')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Learn' })).toHaveAttribute('href', '/learn');
    expect(testedOutCourses(records as AttemptRecord[])).toEqual(new Set(['finding-home']));
  });

  it('under 18 right: not quite, and a way to the first lesson', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    pin('5');
    await open('/test-out/finding-home');
    await runThrough();
    expect(screen.getByText('0 of 20: not quite. The lessons are waiting.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to the first lesson' })).toHaveAttribute('href', '/learn/home-1-vs-5');
    expect(testedOutCourses(records as AttemptRecord[]).size).toBe(0);
  });

  it('an unknown course links back to Learn', async () => {
    await open('/test-out/nope');
    expect(screen.getByText("We couldn't find that course.")).toBeInTheDocument();
  });
});
