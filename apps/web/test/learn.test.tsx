import { act, render, screen } from '@testing-library/react';
import type { AttemptRecord } from '@tonic/shared';
import { describe, expect, it, vi } from 'vitest';

const log = vi.hoisted(() => ({ attempts: [] as unknown[], all: async () => log.attempts, subscribe: () => () => {} }));
vi.mock('../src/lib/audio', () => ({
  audio: { play: () => ({ startsAt: 0, endsAt: 1, stop() {} }), currentTime: () => 0, stopAll() {} },
  useAudioState: () => 'ready',
}));
vi.mock('../src/components/Shell', () => ({
  useAttemptLog: () => log, // stable identity, like the real one
}));

import { I18nProvider } from '@lingui/react';
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { i18n } from '../src/i18n';
import { Route as Learn } from '../src/routes/learn';
import { Route as Lesson } from '../src/routes/lesson';
import { Route as Today } from '../src/routes/today';

// 20 correct attempts over two keys and both timbres: mastered.
const mastered = (skillId: string): AttemptRecord[] =>
  Array.from({ length: 20 }, (_, i) => ({
    id: `${skillId}-${String(i).padStart(2, '0')}`,
    skillIds: [skillId],
    key: i % 2 ? 'C:major' : 'G:major',
    timbre: i % 4 < 2 ? 'piano' : 'synth',
    correct: true,
    selfGrade: null,
    clientTs: new Date(1_700_000_000_000 + i * 1000).toISOString(),
  })) as unknown as AttemptRecord[];

async function open(path: string, attempts: AttemptRecord[] = []) {
  vi.stubGlobal('scrollTo', vi.fn());
  log.attempts = attempts;
  const root = createRootRoute();
  const app = createRoute({ getParentRoute: () => root, id: '_app' });
  const r = (p: string, c: { options: { component?: unknown } }) =>
    createRoute({ getParentRoute: () => app, path: p, component: c.options.component as never });
  const router = createRouter({
    routeTree: root.addChildren([app.addChildren([r('/', Today), r('/learn', Learn), r('/learn/$lessonId', Lesson), createRoute({ getParentRoute: () => app, path: '/practice/$lessonId', component: () => null })])]),
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  render(
    <I18nProvider i18n={i18n}>
      <RouterProvider router={router as never} />
    </I18nProvider>,
  );
  await act(async () => {});
}

describe('today', () => {
  it('with no attempts targets the first lesson and shows no capability', async () => {
    await open('/');
    expect(screen.getByRole('link', { name: 'Start practice' })).toHaveAttribute('href', '/practice/home-1-vs-5');
    expect(screen.queryByText(/You can hear/)).toBeNull();
  });

  it('after mastering 1 and 5 targets the next lesson and shows the capability', async () => {
    await open('/', [...mastered('degree.1.major'), ...mastered('degree.5.major')]);
    expect(screen.getByRole('link', { name: 'Start practice' })).toHaveAttribute('href', '/practice/home-1-3-5');
    expect(screen.getByText('You can hear degrees 1 and 5 in any key.')).toBeInTheDocument();
  });
});

describe('learn', () => {
  it('shows skills mastered per lesson', async () => {
    await open('/learn', mastered('degree.1.major'));
    expect(screen.getByText('1/2 skills mastered')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: '1 of 2 skills mastered' })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /^Practice/ })).toHaveLength(2);
  });
});

describe('lesson', () => {
  it('renders pages with a way to practice', async () => {
    await open('/learn/home-1-vs-5');
    expect(screen.getByText(/Every piece of tonal music/)).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Play' })).toHaveLength(2);
    expect(screen.getByRole('link', { name: 'Start practice' })).toHaveAttribute('href', '/practice/home-1-vs-5');
  });

  it('unknown lesson links back to Learn', async () => {
    await open('/learn/nope');
    expect(screen.getByText("We couldn't find that lesson.")).toBeInTheDocument();
  });
});
