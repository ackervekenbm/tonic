// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { act, fireEvent, render, screen } from '@testing-library/react';
import type { NoteEvent } from '@tonic/engine';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

const fake = vi.hoisted(() => ({
  getState: () => 'ready',
  subscribe: () => () => {},
  unlock: async () => {},
  currentTime: () => 0, outputLatency: () => 0,
  play: vi.fn((es: NoteEvent[]) => ({ startsAt: 0, endsAt: Math.max(...es.map((e) => e.time + e.duration)), stop() {} })),
  playNow: vi.fn(),
  stopAll() {},
  pianoAvailable: () => true,
}));
const records = vi.hoisted(() => [] as unknown[]);
vi.mock('../src/lib/audio', () => ({ audio: fake, useAudioState: () => 'ready' }));
const log = vi.hoisted(() => ({ add: async (a: never) => void records.push(a), all: async () => [...records], subscribe: () => () => {} }));
vi.mock('../src/components/Shell', () => ({ useAttemptLog: () => log, useFirstPull: () => true }));
vi.mock('../src/lib/auth', () => ({ useSession: () => ({ data: { user: { id: 'u1' } } }) }));
// Every question from seed 7, so the test knows the phrase.
vi.mock('@tonic/engine', async (orig) => ({ ...(await orig<object>()), newSeed: () => 7 }));

import { I18nProvider } from '@lingui/react';
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { generate, type DegreeIdParams, type DegreeIdQuestion } from '@tonic/engine';
import { i18n } from '../src/i18n';
import { setAudioChecked } from '../src/lib/audioCheck';
import { content } from '../src/practice/usePracticeSession';
import { Route as Practice } from '../src/routes/practice';
import { _resetSeen } from '../src/progress/seen';

const params: DegreeIdParams = { mode: 'minor', degrees: ['3', '6'], timbres: ['piano'], register: [48, 76] };
const q = generate({ id: 'minor-t', kind: 'degree-id', params }, 7) as DegreeIdQuestion;

beforeAll(() => {
  content.skills.push({ id: 'degree.3.minor', title: 'Flat 3 in minor', mastery: 'ear' }, { id: 'degree.6.minor', title: 'Flat 6 in minor', mastery: 'ear' });
  content.templates.push({ id: 'minor-t', kind: 'degree-id', params, questionCount: 1 });
  content.lessons.push({ id: 'minor-lesson', title: 'Minor', pages: [], exercises: ['minor-t'], skills: ['degree.3.minor', 'degree.6.minor'] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('minor in the player', () => {
  it('the feedback reads ♭6 and ♭7 as "flat 6" and "flat 7" for screen readers, the glyph hidden from them', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.stubGlobal('scrollTo', vi.fn());
    localStorage.clear();
    _resetSeen();
    setAudioChecked();
    localStorage.setItem('tonic.seen.u1', JSON.stringify(['minor-lesson']));
    records.push({ templateId: 'minor-t', skillIds: ['degree.3.minor'], params: { run: 'r0', runKind: 'practice', lesson: 'minor-lesson', runSize: 1 }, correct: true, selfGrade: null, answer: '3', clientTs: new Date(0).toISOString() });
    const root = createRootRoute();
    const app = createRoute({ getParentRoute: () => root, id: '_app' });
    const practice = createRoute({ getParentRoute: () => app, path: '/practice/$lessonId', component: Practice.options.component });
    const router = createRouter({ routeTree: root.addChildren([app.addChildren([practice])]), history: createMemoryHistory({ initialEntries: ['/practice/minor-lesson'] }) });
    render(
      <I18nProvider i18n={i18n}>
        <RouterProvider router={router as never} />
      </I18nProvider>,
    );
    await act(async () => {});
    await act(async () => void vi.advanceTimersByTime(20_000));
    expect(q.answer).toBe('6'); // seed 7
    fireEvent.keyDown(window, { key: '3' });
    const status = screen.getByRole('status');
    const spoken = (el: Element) => {
      const copy = el.cloneNode(true) as Element;
      copy.querySelectorAll('[aria-hidden]').forEach((n) => n.remove());
      return copy.textContent;
    };
    expect(spoken(status)).toContain('Not quite: it was flat 6');
    expect(spoken(status)).not.toContain('♭');
    expect(status).toHaveTextContent('Not quite: it was ♭6'); // shown
    expect(spoken(status)).toContain('flat 6 climbs through flat 7 up to home.');
  });
});
