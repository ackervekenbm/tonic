// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { renderHook } from '@testing-library/react';
import { localDay } from '@tonic/engine';
import { describe, expect, it, vi } from 'vitest';

const log = vi.hoisted(() => ({ all: async () => [], subscribe: () => () => {} }));
vi.mock('../src/components/Shell', () => ({ useAttemptLog: () => log, useFirstPull: () => true }));
vi.mock('../src/lib/auth', () => ({ useSession: () => ({ data: { user: { id: 'u1' } } }) }));

import { useProgress } from '../src/progress/useProgress';

describe('useProgress', () => {
  it('gives the local day, so no screen runs a timer of its own', () => {
    const { result } = renderHook(() => useProgress());
    expect(result.current.today).toBe(localDay(Date.now(), new Date().getTimezoneOffset()));
  });
});
