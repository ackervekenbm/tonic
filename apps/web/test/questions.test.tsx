// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { act, renderHook } from '@testing-library/react';
import type { Mastery } from '@tonic/engine';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/lib/audioCheck', () => ({ useAudioChecked: () => false }));

import { buildQuestions, sameQuestion, usePracticeSession } from '../src/practice/usePracticeSession';
import { skillProgress } from '../src/progress/useMastery';

const engine = { getState: () => 'locked', subscribe: () => () => {}, stopAll() {} } as never;
const log = { add: async () => {}, all: async () => [], subscribe: () => () => {} } as never;

describe('session questions', () => {
  it('never asks the same question twice in a row, even with one template', () => {
    // Every seed twice: without redraws each question would repeat the one before it.
    let n = 0;
    const seed = () => Math.floor(n++ / 2) + 1;
    const qs = buildQuestions([{ templateId: 'name-naturals', count: 20 }], seed, 69);
    expect(qs).toHaveLength(20);
    qs.slice(1).forEach((q, i) => expect(sameQuestion(qs[i]!, q)).toBe(false));
  });

  it('a silent question starts without sound or the audio check', () => {
    const { result } = renderHook(() => usePracticeSession([{ templateId: 'name-naturals', count: 2 }], { engine, log }));
    expect(result.current.phase).toBe('answering');
  });

  it('answering a silent question turns sound on (a key press too), so its feedback note is heard', () => {
    const unlock = vi.fn(async () => {});
    const locked = { getState: () => 'locked', subscribe: () => () => {}, stopAll() {}, unlock, play: () => ({ startsAt: 0, endsAt: 1, stop() {} }), currentTime: () => 0, outputLatency: () => 0, pianoAvailable: () => false } as never;
    const { result } = renderHook(() => usePracticeSession([{ templateId: 'name-naturals', count: 2 }], { engine: locked, log, warmup: true }));
    act(() => result.current.answer(result.current.question.answer));
    expect(unlock).toHaveBeenCalledTimes(1);
  });
});

describe('skillProgress', () => {
  const m = (trials: number, accuracy: number, mastered = false) => ({ trials, accuracy, keys: 2, timbres: 2, mastered }) as Mastery;
  it('grows with answers and accuracy, stays under 1 until mastered', () => {
    expect(skillProgress(undefined)).toBe(0);
    expect(skillProgress(m(10, 0.9))).toBeCloseTo(0.5);
    expect(skillProgress(m(20, 0.45))).toBeCloseTo(0.5);
    expect(skillProgress(m(20, 1))).toBe(0.95);
    expect(skillProgress(m(20, 1, true))).toBe(1);
  });
});
