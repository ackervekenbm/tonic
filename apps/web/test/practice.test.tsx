import { act, renderHook } from '@testing-library/react';
import { generateDegreeId, keyId, resolution, type AudioEngine, type Degree, type DegreeIdParams, type NoteEvent } from '@tonic/engine';
import { AttemptRecord } from '@tonic/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { usePracticeSession } from '../src/practice/usePracticeSession';
import type { AttemptLog } from '../src/sync/outbox';

const LESSON = 'home-1-vs-5'; // one template (deg-1-5-major), 20 questions
const PARAMS: DegreeIdParams = { mode: 'major', degrees: ['1', '5'], timbres: ['piano', 'synth'], register: [48, 76] };
const end = (es: NoteEvent[]) => Math.max(0, ...es.map((e) => e.time + e.duration));

// Deterministic engine: the audio clock stays at 0, so each play() ends after its events' length.
function fakeEngine() {
  const plays: { events: NoteEvent[]; timbre: string }[] = [];
  const calls: string[] = [];
  const engine: AudioEngine = {
    getState: () => 'ready',
    subscribe: () => () => {},
    unlock: async () => {},
    currentTime: () => 0,
    play(events, timbre) {
      plays.push({ events, timbre });
      calls.push('play');
      return { endsAt: end(events), stop: () => {} };
    },
    playNow: vi.fn(),
    stopAll: vi.fn(),
    pianoAvailable: () => true,
  };
  return { engine, plays, calls };
}

function memoryLog() {
  const records: AttemptRecord[] = [];
  const log = { add: async (a: AttemptRecord) => void records.push(a) } as unknown as AttemptLog;
  return { log, records };
}

const seq = (...seeds: number[]) => {
  let i = 0;
  return () => seeds[i++ % seeds.length]!;
};
const q = (seed: number) => generateDegreeId('deg-1-5-major', PARAMS, seed);

function setup(seed: () => number, now = () => 1_000) {
  const e = fakeEngine();
  const l = memoryLog();
  const hook = renderHook(() => usePracticeSession(LESSON, { engine: e.engine, log: l.log, now, seed }));
  return { ...e, ...l, hook };
}
const finishPrompt = () => act(() => void vi.advanceTimersByTime(10_000));

describe('usePracticeSession', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('plays cadence then prompt on start', () => {
    const { plays, hook } = setup(seq(1, 2));
    const q1 = q(1);
    expect(hook.result.current.phase).toBe('listening');
    expect(hook.result.current.total).toBe(20);
    expect(plays).toEqual([{ events: [...q1.context, ...q1.prompt], timbre: q1.timbre }]);
    finishPrompt();
    expect(hook.result.current.phase).toBe('answering');
  });

  it('skips cadence when key repeats', () => {
    let other = 2;
    while (keyId(q(other).key) !== keyId(q(1).key)) other++;
    const { plays, hook } = setup(seq(1, other));
    finishPrompt();
    act(() => hook.result.current.answer('1'));
    act(() => hook.result.current.next());
    const q2 = q(other);
    expect(plays.at(-1)!.events).toEqual([{ ...q2.prompt[0]!, time: 0 }]);
  });

  it('correct answer records attempt with correct=true', async () => {
    let t = 1_000;
    const { records, hook, plays } = setup(seq(1), () => t);
    const q1 = q(1);
    finishPrompt();
    t += 850;
    act(() => hook.result.current.answer(q1.answer));
    expect(records).toHaveLength(1);
    const rec = AttemptRecord.parse(records[0]);
    expect(rec).toMatchObject({
      skillIds: q1.skillIds,
      templateId: 'deg-1-5-major',
      generatorVersion: q1.generatorVersion,
      seed: 1,
      params: PARAMS,
      key: keyId(q1.key),
      timbre: q1.timbre,
      answer: q1.answer,
      correct: true,
      selfGrade: null,
      latencyMs: 850,
      clientTs: new Date(t).toISOString(),
    });
    expect(rec.contentVersion).toMatch(/^[0-9a-f]{12}$/);
    expect(hook.result.current.phase).toBe('feedback');
    expect(plays.at(-1)!.events).toEqual(resolution(q1, q1.answer));
  });

  it('wrong answer plays chosen then correct resolution', () => {
    const { records, hook, plays } = setup(seq(1));
    const q1 = q(1);
    const wrong: Degree = q1.answer === '1' ? '5' : '1';
    finishPrompt();
    act(() => hook.result.current.answer(wrong));
    expect(records[0]!.correct).toBe(false);
    const mine = resolution(q1, wrong);
    const right = resolution(q1, q1.answer).map((e) => ({ ...e, time: e.time + end(mine) + 0.5 }));
    expect(plays.at(-1)!.events).toEqual([...mine, ...right]);
  });

  it('double tap records one attempt', () => {
    const { records, hook } = setup(seq(1));
    finishPrompt();
    act(() => {
      hook.result.current.answer('1');
      hook.result.current.answer('5');
    });
    expect(records).toHaveLength(1);
  });

  it('ignores answers before the prompt has finished', () => {
    const { records, hook } = setup(seq(1));
    act(() => hook.result.current.answer('1'));
    expect(records).toHaveLength(0);
  });

  it('summary after last question', () => {
    const seeds = Array.from({ length: 20 }, (_, i) => i + 1);
    const { records, hook } = setup(seq(...seeds));
    for (let i = 0; i < 20; i++) {
      expect(hook.result.current.index).toBe(i);
      finishPrompt();
      act(() => hook.result.current.answer('1'));
      act(() => hook.result.current.next());
    }
    expect(hook.result.current.phase).toBe('summary');
    expect(records).toHaveLength(20);
    const ones = seeds.filter((s) => q(s).answer === '1').length;
    expect(hook.result.current.results).toEqual([
      { skillId: 'degree.1.major', correct: ones, total: ones },
      { skillId: 'degree.5.major', correct: 0, total: 20 - ones },
    ]);
  });
});
