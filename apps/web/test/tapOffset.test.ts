// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearTapOffset, getTapOffset, setTapOffset } from '../src/lib/tapOffset';

describe('tap offset', () => {
  beforeEach(clearTapOffset);

  it('is null until set, then per device under tonic.tapOffsetMs', () => {
    expect(getTapOffset()).toBeNull();
    setTapOffset(180);
    expect(localStorage.getItem('tonic.tapOffsetMs')).toBe('180');
    expect(getTapOffset()).toBe(180);
  });

  it('a stored non-number reads as not calibrated', () => {
    localStorage.setItem('tonic.tapOffsetMs', 'soon');
    expect(getTapOffset()).toBeNull();
  });

  it('keeps the value in memory when storage throws', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    setTapOffset(-20);
    expect(getTapOffset()).toBe(-20);
    spy.mockRestore();
  });
});
