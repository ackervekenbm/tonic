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

  it('explains the answer after every response, and names the right one when wrong', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await open('/practice/home-1-vs-5');
    const line = { 1: '1 is home: nothing left to resolve.', 5: '5 climbs through 6 and 7 up to home: hear how it pulls there.' } as const;
    for (let i = 0; i < 6; i++) {
      await act(async () => void vi.advanceTimersByTime(10_000));
      fireEvent.pointerDown(screen.getByRole('button', { name: 'Degree 5' }), { button: 0 });
      const status = screen.getByRole('status');
      if (status.textContent!.includes('Correct')) expect(status).toHaveTextContent(line[5]);
      else {
        expect(status).toHaveTextContent('Not quite: it was 1');
        expect(status).toHaveTextContent(line[1]);
      }
      await act(async () => void vi.advanceTimersByTime(400));
      fireEvent.pointerDown(screen.getByText('Tap anywhere to continue'), { button: 0 });
    }
  });
});
