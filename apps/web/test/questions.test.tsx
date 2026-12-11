// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { act, renderHook } from '@testing-library/react';
import type { Mastery } from '@tonic/engine';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../src/lib/audioCheck', () => ({ useAudioChecked: () => false }));

import { keyId } from '@tonic/engine';
import type { AttemptRecord } from '@tonic/shared';
import { runPlan } from '../src/practice/plan';
import { buildQuestions, findLesson, sameQuestion, spreadKeys, usePracticeSession } from '../src/practice/usePracticeSession';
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

describe('lesson runs', () => {
  it('every logged answer of a run shares its run id, kind, lesson and size', () => {
    const added: AttemptRecord[] = [];
    const tagging = { ...(log as object), add: async (r: AttemptRecord) => void added.push(r) } as never;
    const locked = { getState: () => 'locked', subscribe: () => () => {}, stopAll() {}, unlock: async () => {}, play: () => ({ startsAt: 0, endsAt: 1, stop() {} }), currentTime: () => 0, outputLatency: () => 0, pianoAvailable: () => false } as never;
    let t = 1e12;
    const { result } = renderHook(() =>
      usePracticeSession([{ templateId: 'name-naturals', count: 2 }], { engine: locked, log: tagging, run: { lesson: 'nk-keyboard', kind: 'test' }, now: () => (t += 1000) }),
    );
    act(() => result.current.answer(result.current.question.answer));
    act(() => result.current.next());
    act(() => result.current.answer(result.current.question.answer));
    expect(added).toHaveLength(2);
    const id = added[0]!.params.run;
    expect(typeof id).toBe('string');
    for (const a of added) expect(a.params).toMatchObject({ run: id, runKind: 'test', lesson: 'nk-keyboard', runSize: 2 });
  });

  it('a 20-question test of home-1-3-5 asks at least 4 keys, never the same key twice in a row', () => {
    for (let s = 1; s <= 20; s++) {
      // A seed source that keeps returning one key's seed would give a single key without the spread.
      let n = s;
      const qs = spreadKeys(buildQuestions(runPlan(findLesson('home-1-3-5')!, 'test', []), () => n, 69), () => buildQuestions([{ templateId: 'deg-1-3-5-major', count: 1 }], () => ++n * 7919, 69)[0]!);
      const keys = qs.map((q) => keyId(q.key!));
      expect(qs).toHaveLength(20);
      expect(new Set(keys).size).toBeGreaterThanOrEqual(4);
      keys.slice(1).forEach((k, i) => expect(k).not.toBe(keys[i]));
    }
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
