// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { act, fireEvent, render, screen } from '@testing-library/react';
import { KIND_REGISTRY, type NoteEvent } from '@tonic/engine';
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
import { keyLabel } from '../src/components/CircleOfFifths';
import { courseTemplates, testedOutCourses, testOutTemplates } from '../src/progress/testOut';
import { Route as TestOut } from '../src/routes/testout';

async function open(path: string, before: unknown[] = []) {
  vi.stubGlobal('scrollTo', vi.fn());
  records.length = 0;
  records.push(...before);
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

// The whole Finding home course, every kind mixed: one seed for every question, chosen so each degree-id template asks 1.
// Self-graded kinds (hum) can't pass a test-out, so the run leaves them out.
const graded = () => testOutTemplates('finding-home');
function pin() {
  const ts = graded().map((id) => content.templates.find((x) => x.id === id)!);
  const ask = (seed: number) => ts.map((t) => KIND_REGISTRY[t.kind].generate(t.id, t.params as never, seed));
  let seed = 1;
  while (ask(seed).some((q) => q.kind === 'degree-id' && q.answer !== '1')) seed++;
  vi.spyOn(crypto, 'getRandomValues').mockImplementation(((a: Uint32Array) => ((a[0] = seed), a)) as never);
  const qs = ask(seed);
  return { chord: qs.find((q) => q.kind === 'chord-id')!.answer, key: qs.find((q) => q.kind === 'key-signature')!.answer, kinds: new Set(qs.map((q) => q.kind)) };
}

describe('test out of the full Finding home course', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('guides each template\'s first question, mixes degree, bass, key-signature and chord questions, reaches its summary and passes the course', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { chord, key, kinds } = pin();
    expect(kinds).toEqual(new Set(['degree-id', 'key-signature', 'chord-id']));
    await open('/test-out/finding-home');
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    let bassGuided = false;
    for (let i = 0; i < 20; i++) {
      await prompt();
      // Each template's first question is guided: the bass one too, though a melody degree-id came first.
      bassGuided ||= !!screen.queryByText(/^Is it home \(1\), the fourth \(4\),? or the fifth \(5\)\? Tap your answer\./);
      const button =
        screen.queryByRole('button', { name: 'Degree 1' }) ?? screen.queryByRole('button', { name: chord }) ?? screen.getByRole('button', { name: `${keyLabel(key)} major` });
      fireEvent.pointerDown(button, { button: 0 });
      await settle();
      proceed();
    }
    await act(async () => {});
    expect(bassGuided).toBe(true);
    const templates = new Set((records as AttemptRecord[]).map((a) => a.templateId));
    expect(templates).toEqual(new Set(graded()));
    expect(courseTemplates('finding-home')).toContain('hum-1-3-5');
    expect((records as AttemptRecord[]).every((a) => a.correct)).toBe(true);
    expect(screen.getByRole('heading', { level: 1, name: 'Passed: Finding home is done' })).toBeInTheDocument();
    expect(testedOutCourses(records as AttemptRecord[])).toEqual(new Set(['finding-home']));
  });
});

describe('test out of Minor & modes', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('starts with the course\'s first template, guided, and logs its answer with the run id', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await open('/test-out/minor-modes');
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    await prompt();
    expect(screen.getByText('Was it major or minor? Tap your answer. Replay plays it all again; Play tonic plays home.')).toBeInTheDocument();
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Major' }), { button: 0 });
    await settle();
    const [a] = records as AttemptRecord[];
    expect(a).toMatchObject({ templateId: 'mode-major-minor-cadence', skillIds: ['mode.major-minor'] });
    expect(typeof a!.params?.testOut).toBe('string');
  });
});

describe('test out of Chords & progressions', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('starts with the triad template, guided, and logs its answer with the run id', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await open('/test-out/chords');
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    await prompt();
    expect(screen.getByText(/^Was it major or minor\? Tap your answer\./)).toBeInTheDocument();
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Major' }), { button: 0 });
    await settle();
    const [a] = records as AttemptRecord[];
    expect(a).toMatchObject({ templateId: 'triad-major-minor' });
    expect(a!.skillIds[0]).toMatch(/^triad\.(major|minor)$/);
    expect(typeof a!.params?.testOut).toBe('string');
  });
});
