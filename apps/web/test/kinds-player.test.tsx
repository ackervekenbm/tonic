import { act, fireEvent, render, screen } from '@testing-library/react';
import type { NoteEvent } from '@tonic/engine';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

// A kind the player has never heard of, registered only here: the player must run it from the registries alone.
const fake = vi.hoisted(() => ({
  getState: () => 'ready',
  subscribe: () => () => {},
  unlock: async () => {},
  currentTime: () => 0,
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
import { KIND_REGISTRY } from '@tonic/engine';
import { ANSWER_UI, COACH } from '../src/exercises/registry';
import { i18n } from '../src/i18n';
import { setAudioChecked } from '../src/lib/audioCheck';
import { content } from '../src/practice/usePracticeSession';
import { _resetSeen } from '../src/progress/seen';
import { Route as Practice } from '../src/routes/practice';

beforeAll(() => {
  const note = (time: number) => ({ midi: 60, time, duration: 1, velocity: 0.8 });
  (KIND_REGISTRY as unknown as Record<string, unknown>)['test-kind'] = {
    version: 1,
    generate: (templateId: string, params: object, seed: number) => ({
      kind: 'test-kind', templateId, generatorVersion: 1, seed, params, key: null, tonicMidi: null, timbre: null,
      context: [note(0)], prompt: [note(1.5)], skillIds: ['test.skill'], answer: 'yes',
    }),
    grade: (q: { answer: string }, a: string) => a === q.answer,
  };
  (ANSWER_UI as unknown as Record<string, unknown>)['test-kind'] = ({ onAnswer, phase }: { onAnswer(a: string): void; phase: string }) => (
    <button type="button" disabled={phase !== 'answering'} onClick={() => onAnswer('yes')}>
      Yes
    </button>
  );
  (COACH as unknown as Record<string, unknown>)['test-kind'] = {
    first: () => ({ listening: 'Listen up.', answering: 'Say yes.' }),
    ask: () => 'Yes or no?',
    explain: () => 'It was yes.',
  };
  content.skills.push({ id: 'test.skill', title: 'Test skill', mastery: 'ear' });
  content.templates.push({ id: 'test-t', kind: 'test-kind', params: {}, questionCount: 3 } as never);
  content.lessons.push({ id: 'test-lesson', title: 'Test lesson', pages: [], exercises: ['test-t'], skills: ['test.skill'] });
});

async function open(seen: boolean) {
  vi.stubGlobal('scrollTo', vi.fn());
  records.length = 0;
  localStorage.clear();
  _resetSeen();
  setAudioChecked();
  if (seen) localStorage.setItem('tonic.seen.u1', JSON.stringify(['test-lesson']));
  const root = createRootRoute();
  const app = createRoute({ getParentRoute: () => root, id: '_app' });
  const practice = createRoute({ getParentRoute: () => app, path: '/practice/$lessonId', component: Practice.options.component });
  const learn = createRoute({ getParentRoute: () => root, path: '/learn', component: () => 'learn page' });
  const lesson = createRoute({ getParentRoute: () => root, path: '/learn/$lessonId', component: () => 'lesson page' });
  const router = createRouter({
    routeTree: root.addChildren([app.addChildren([practice]), learn, lesson]),
    history: createMemoryHistory({ initialEntries: ['/practice/test-lesson'] }),
  });
  render(
    <I18nProvider i18n={i18n}>
      <RouterProvider router={router as never} />
    </I18nProvider>,
  );
  await act(async () => {});
  return router;
}

describe('a new exercise kind in the player', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('an unseen lesson of the kind opens its lesson page first', async () => {
    const router = await open(false);
    expect(await screen.findByText('lesson page')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/learn/test-lesson');
  });

  it('its warm-up plays through on the registered UI and logs nothing', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await open(true);
    expect(screen.getByText(/Warm-up/)).toBeInTheDocument();
    for (let i = 0; i < 5; i++) {
      await act(async () => void vi.advanceTimersByTime(10_000));
      expect(screen.getByRole('status')).toHaveTextContent('Yes or no?');
      fireEvent.click(screen.getByRole('button', { name: 'Yes' }));
      expect(screen.getByRole('status')).toHaveTextContent('Correct');
      expect(screen.getByRole('status')).toHaveTextContent('It was yes.');
      expect(screen.getByRole('status')).not.toHaveTextContent('Key:');
      await act(async () => void vi.advanceTimersByTime(400));
      fireEvent.pointerDown(screen.getByText('Tap anywhere to continue'), { button: 0 });
    }
    expect(await screen.findByText(/Warm-up done/)).toBeInTheDocument();
    expect(records).toHaveLength(0);
  });
});
