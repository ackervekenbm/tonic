import { act, fireEvent, render, screen } from '@testing-library/react';
import type { NoteEvent } from '@tonic/engine';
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
vi.mock('../src/components/Shell', () => ({
  useAttemptLog: () => ({ add: async (a: unknown) => void records.push(a), all: async () => records }),
}));

import { I18nProvider } from '@lingui/react';
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { i18n } from '../src/i18n';
import { generateDegreeId } from '@tonic/engine';
import { content } from '../src/practice/usePracticeSession';
import { Route as Practice } from '../src/routes/practice';

async function open(path: string) {
  vi.stubGlobal('scrollTo', vi.fn()); // jsdom lacks it; the router restores scroll
  const root = createRootRoute();
  const app = createRoute({ getParentRoute: () => root, id: '_app' });
  const practice = createRoute({ getParentRoute: () => app, path: '/practice/$lessonId', component: Practice.options.component });
  const learn = createRoute({ getParentRoute: () => root, path: '/learn', component: () => 'learn page' });
  const router = createRouter({
    routeTree: root.addChildren([app.addChildren([practice]), learn]),
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  render(
    <I18nProvider i18n={i18n}>
      <RouterProvider router={router as never} />
    </I18nProvider>,
  );
  await act(async () => {});
}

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
  });

  it('plays a whole session through to the summary', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await open('/practice/home-1-vs-5');
    for (let i = 0; i < 20; i++) {
      await act(async () => void vi.advanceTimersByTime(10_000)); // prompt finishes
      fireEvent.pointerDown(screen.getByRole('button', { name: 'Degree 1' }), { button: 0 });
      expect(screen.getByRole('status')).toHaveTextContent(/Key: .+ major/);
      await act(async () => void vi.advanceTimersByTime(400)); // taps right after answering are ignored
      fireEvent.pointerDown(screen.getByText('Tap anywhere to continue'), { button: 0 });
    }
    expect(await screen.findByRole('heading', { name: 'Session complete' })).toBeInTheDocument();
    expect(records).toHaveLength(20);
    expect(screen.getByText('Hear degree 1 (home) in a major key')).toBeInTheDocument();
    expect(screen.getAllByText(/correct this session/)).toHaveLength(2);
  });

  // Pins the first question: a seed whose degree-1-vs-5 question has the wanted answer.
  const pinAnswer = (want: '1' | '5') => {
    const t = content.templates.find((x) => x.id === 'deg-1-5-major')!;
    let seed = 1;
    while (generateDegreeId(t.id, t.params, seed).answer !== want) seed++;
    vi.spyOn(crypto, 'getRandomValues').mockImplementation(((a: Uint32Array) => ((a[0] = seed), a)) as never);
  };
  const line = { 1: '1 is home: nothing left to resolve.', 5: '5 climbs through 6 and 7 up to home: hear how it pulls there.' } as const;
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
  });
});
