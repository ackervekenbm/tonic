// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { afterEach, describe, expect, it, vi } from 'vitest';
import { requestPersistence } from '../src/lib/persist';

const stubPersist = (impl: () => Promise<boolean>) => {
  const persist = vi.fn(impl);
  vi.stubGlobal('navigator', { ...navigator, storage: { persist } });
  return persist;
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('requestPersistence', () => {
  it('asks once per device, whatever the answer', async () => {
    const persist = stubPersist(async () => false);
    await expect(requestPersistence()).resolves.toBe(false);
    await expect(requestPersistence()).resolves.toBe(false);
    expect(persist).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem('tonic.persistAsked')).not.toBeNull();
  });

  it('resolves what the browser granted', async () => {
    stubPersist(async () => true);
    await expect(requestPersistence()).resolves.toBe(true);
  });

  it('resolves false without the API', async () => {
    vi.stubGlobal('navigator', { ...navigator, storage: undefined });
    await expect(requestPersistence()).resolves.toBe(false);
  });

  it('never throws and asks again next time when storage or persist fails', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const persist = stubPersist(async () => {
      throw new Error('nope');
    });
    await expect(requestPersistence()).resolves.toBe(false);
    await expect(requestPersistence()).resolves.toBe(false);
    expect(persist).toHaveBeenCalledTimes(2);
  });
});
