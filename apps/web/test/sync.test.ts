import { renderHook } from '@testing-library/react';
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
});
