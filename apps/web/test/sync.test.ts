// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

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
    const { unmount } = renderHook(() => useSync({ log, fetch: f, onUnauthorized: () => {} }));
    await flush();
    expect(pulls()).toBe(1);
    document.dispatchEvent(new Event('visibilitychange')); // jsdom's visibilityState is 'visible'
    await flush();
    expect(pulls()).toBe(2);
    window.dispatchEvent(new Event('online'));
    await flush();
    expect(pulls()).toBe(3);
    unmount();
  });

  it('reports the first pull as settled, even offline, so progress never waits forever', async () => {
    const log = { unsynced: async () => [], getCursor: async () => null, subscribe: () => () => {} } as unknown as AttemptLog;
    const f = vi.fn<typeof fetch>(async () => {
      throw new TypeError('offline');
    });
    const { result, unmount } = renderHook(() => useSync({ log, fetch: f, onUnauthorized: () => {} }));
    expect(result.current).toBe(false);
    await act(flush);
    expect(result.current).toBe(true);
    unmount();
  });

  it('counts a first pull that hangs as settled after 4 s', async () => {
    vi.useFakeTimers();
    const log = { unsynced: async () => [], getCursor: async () => null, subscribe: () => () => {} } as unknown as AttemptLog;
    const f = vi.fn<typeof fetch>(() => new Promise(() => {})); // captive portal, stalled server
    const { result, unmount } = renderHook(() => useSync({ log, fetch: f, onUnauthorized: () => {} }));
    await act(async () => void vi.advanceTimersByTime(3_999));
    expect(result.current).toBe(false);
    await act(async () => void vi.advanceTimersByTime(1));
    expect(result.current).toBe(true);
    unmount();
    vi.useRealTimers();
  });
});
