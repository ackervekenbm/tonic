// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { renderHook, waitFor } from '@testing-library/react';
import { loadContent } from '@tonic/content';
import type { AttemptRecord } from '@tonic/shared';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

const log = vi.hoisted(() => ({ attempts: [] as unknown[], all: async () => log.attempts, subscribe: () => () => {} }));
vi.mock('../src/components/Shell', () => ({ useAttemptLog: () => log, useFirstPull: () => true }));
vi.mock('../src/lib/auth', () => ({ useSession: () => ({ data: { user: { id: 'u1' } } }) }));

import { useProgress } from '../src/progress/useProgress';

const lesson = loadContent().lessons.find((l) => l.id === 'nk-higher-lower')!;

/** A fully right run that ends at `end` (an instant with its offset). */
const run = (kind: 'test' | 'retest', end: string) => {
  const size = kind === 'test' ? 20 : 10;
  return Array.from({ length: size }, (_, i) => ({
    id: `${end}-${String(i).padStart(2, '0')}`,
    templateId: lesson.exercises[0]!,
    params: { run: end, runKind: kind, lesson: lesson.id, runSize: size },
    correct: true,
    clientTs: new Date(Date.parse(end) - (size - 1 - i) * 1000).toISOString(),
  })) as unknown as AttemptRecord[];
};

/** The lesson's progress as the screens get it, with the clock at `now`. */
async function progressAt(now: string) {
  vi.setSystemTime(new Date(now));
  const { result, unmount } = renderHook(() => useProgress());
  await waitFor(() => expect(result.current.loaded).toBe(true));
  const p = result.current.lessons.get(lesson.id)!;
  unmount();
  return p;
}

// Days are counted in the device's time zone, so the test picks one that changes its clocks.
describe('lesson days across a clock change', () => {
  const tz = process.env.TZ;
  beforeAll(() => {
    process.env.TZ = 'Europe/Brussels';
    vi.useFakeTimers({ toFake: ['Date'] });
  });
  afterEach(() => {
    log.attempts = [];
  });
  afterAll(() => {
    vi.useRealTimers();
    if (tz === undefined) delete process.env.TZ;
    else process.env.TZ = tz;
  });

  it('keeps a late-evening pass on its day after summer time starts', async () => {
    log.attempts = [...run('test', '2026-03-10T23:30:00+01:00'), ...run('retest', '2026-03-11T10:00:00+01:00'), ...run('retest', '2026-03-14T10:00:00+01:00')];
    expect((await progressAt('2026-03-20T12:00:00+01:00')).step).toBe('mastered');
    expect((await progressAt('2026-04-02T12:00:00+02:00')).step).toBe('mastered');
  });

  it('keeps a re-test just after midnight on its day after summer time ends', async () => {
    log.attempts = [...run('test', '2026-10-10T10:00:00+02:00'), ...run('retest', '2026-10-11T10:00:00+02:00'), ...run('retest', '2026-10-14T00:30:00+02:00')];
    expect((await progressAt('2026-10-20T12:00:00+02:00')).step).toBe('mastered');
    expect((await progressAt('2026-11-02T12:00:00+01:00')).step).toBe('mastered');
  });
});
