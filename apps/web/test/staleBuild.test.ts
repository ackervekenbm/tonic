// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearReloaded, reloadOnceOnPreloadError } from '../src/lib/staleBuild';

const preloadError = () => new Event('vite:preloadError', { cancelable: true });

afterEach(() => {
  vi.restoreAllMocks();
  sessionStorage.clear();
});

describe('reloadOnceOnPreloadError', () => {
  it('reloads once, then lets the error through until the app has rendered', () => {
    const reload = vi.fn();
    const first = preloadError();
    reloadOnceOnPreloadError(first, reload);
    expect(first.defaultPrevented).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);

    const second = preloadError();
    reloadOnceOnPreloadError(second, reload);
    expect(second.defaultPrevented).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);

    clearReloaded();
    reloadOnceOnPreloadError(preloadError(), reload);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('does not reload when storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const reload = vi.fn();
    const e = preloadError();
    reloadOnceOnPreloadError(e, reload);
    expect(reload).not.toHaveBeenCalled();
    expect(e.defaultPrevented).toBe(false);
  });
});
