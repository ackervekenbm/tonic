// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { createRng } from '../src/rng';

describe('rng', () => {
  it('same seed gives same sequence', () => {
    const a = createRng(42);
    const b = createRng(42);
    const seq = (r: ReturnType<typeof createRng>) => Array.from({ length: 10 }, () => r.next());
    expect(seq(a)).toEqual(seq(b));
  });

  it('int stays in range', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 0xffffffff }),
        fc.integer({ min: -50, max: 50 }),
        fc.integer({ min: -50, max: 50 }),
        (seed, x, y) => {
          const [min, max] = [Math.min(x, y), Math.max(x, y)];
          const n = createRng(seed).int(min, max);
          expect(Number.isInteger(n)).toBe(true);
          expect(n).toBeGreaterThanOrEqual(min);
          expect(n).toBeLessThanOrEqual(max);
        },
      ),
    );
  });

  it('pick returns an element', () => {
    const items = ['a', 'b', 'c'];
    expect(items).toContain(createRng(1).pick(items));
  });
});
