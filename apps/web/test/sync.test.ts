// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { AttemptLog } from '../src/sync/outbox';
import { useSync } from '../src/sync/useSync';

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('useSync', () => {
  it('pulls other devices\' attempts again when the tab becomes visible or comes online', async () => {
    const log = {
      unsynced: async () => [],
      getCursor: async () => null,
      setCursor: async () => {},
      merge: async () => {},
      subscribe: () => () => {},
    } as unknown as AttemptLog;
    const f = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ attempts: [], next: null })));
    const pulls = () => f.mock.calls.filter(([url]) => String(url).startsWith('/api/attempts?')).length;
    const { result, unmount } = renderHook(() => useSync({ log, userId: 'ana', fetch: f, onUnauthorized: () => {} }));
    await act(flush);
    expect(pulls()).toBe(1);
    expect(result.current.offline).toBe(false);
    document.dispatchEvent(new Event('visibilitychange')); // jsdom's visibilityState is 'visible'
    await flush();
    expect(pulls()).toBe(2);
    window.dispatchEvent(new Event('online'));
    await flush();
    expect(pulls()).toBe(3);
    unmount();
  });

  it('names the log\'s user on every request, so the API can refuse it under another session', async () => {
    const log = {
      unsynced: async () => [{ id: '1' }],
      markSynced: async () => {},
      getCursor: async () => null,
      merge: async () => {},
      subscribe: () => () => {},
    } as unknown as AttemptLog;
    const f = vi.fn<typeof fetch>(async () => new Response(null, { status: 401 }));
    const { unmount } = renderHook(() => useSync({ log, userId: 'ana', fetch: f, onUnauthorized: () => {} }));
    await act(flush);
    const sent = f.mock.calls.map(([, init]) => [init?.method ?? 'GET', new Headers(init?.headers).get('x-tonic-user')]);
    expect(sent.sort()).toEqual([['GET', 'ana'], ['POST', 'ana']]);
    unmount();
  });

  it('reports the first pull as settled, even offline (and says it is offline), so progress never waits forever', async () => {
    const log = { unsynced: async () => [], getCursor: async () => null, subscribe: () => () => {} } as unknown as AttemptLog;
    const f = vi.fn<typeof fetch>(async () => {
      throw new TypeError('offline');
    });
    const { result, unmount } = renderHook(() => useSync({ log, userId: 'ana', fetch: f, onUnauthorized: () => {} }));
    expect(result.current.pulled).toBe(false);
    await act(flush);
    expect(result.current.pulled).toBe(true);
    expect(result.current.offline).toBe(true);
    await act(async () => void window.dispatchEvent(new Event('offline')));
    expect(result.current.offline).toBe(true);
    unmount();
  });

  it('an empty outbox flushes without a request, so it never clears offline', async () => {
    vi.useFakeTimers();
    let changed = () => {};
    const log = { unsynced: async () => [], getCursor: async () => null, subscribe: (fn: () => void) => ((changed = fn), () => {}) } as unknown as AttemptLog;
    const f = vi.fn<typeof fetch>(async () => {
      throw new TypeError('offline');
    });
    const { result, unmount } = renderHook(() => useSync({ log, userId: 'ana', fetch: f, onUnauthorized: () => {} }));
    await act(async () => void (await vi.advanceTimersByTimeAsync(10)));
    expect(result.current.offline).toBe(true);
    const calls = f.mock.calls.length;
    changed(); // a change in the log: a debounced flush of nothing
    await act(async () => void (await vi.advanceTimersByTimeAsync(2_100)));
    expect(f.mock.calls.length).toBe(calls);
    expect(result.current.offline).toBe(true);
    unmount();
    vi.useRealTimers();
  });

  it('counts a first pull that hangs as settled after 4 s', async () => {
    vi.useFakeTimers();
    const log = { unsynced: async () => [], getCursor: async () => null, subscribe: () => () => {} } as unknown as AttemptLog;
    const f = vi.fn<typeof fetch>(() => new Promise(() => {})); // captive portal, stalled server
    const { result, unmount } = renderHook(() => useSync({ log, userId: 'ana', fetch: f, onUnauthorized: () => {} }));
    await act(async () => void vi.advanceTimersByTime(3_999));
    expect(result.current.pulled).toBe(false);
    await act(async () => void vi.advanceTimersByTime(1));
    expect(result.current.pulled).toBe(true);
    unmount();
    vi.useRealTimers();
  });
});
