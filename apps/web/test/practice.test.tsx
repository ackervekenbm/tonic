// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { act, renderHook } from '@testing-library/react';
import {
  degreeToMidi,
  generate,
  fromAnchor,
  generateDegreeId,
  keyId,
  resolution,
  type AudioEngine,
  type Degree,
  type DegreeIdParams,
  type EngineState,
  type NoteEvent,
} from '@tonic/engine';
import { AttemptRecord } from '@tonic/shared';
import { setAudioChecked } from '../src/lib/audioCheck';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { requestPersistence } from '../src/lib/persist';
import { runPlan, type PlanItem } from '../src/practice/plan';
import type { RunKind } from '../src/progress/lessonProgress';
import { content, usePracticeSession } from '../src/practice/usePracticeSession';
import type { AttemptLog } from '../src/sync/outbox';

vi.mock('../src/lib/persist', () => ({ requestPersistence: vi.fn(async () => false) }));

const PLAN: PlanItem[] = [{ templateId: 'deg-1-5-major', count: 20 }];
const PARAMS: DegreeIdParams = { mode: 'major', degrees: ['1', '5'], timbres: ['piano', 'synth', 'organ', 'pluck'], register: [48, 76], skill: 'home.1-vs-5' };
const end = (es: NoteEvent[]) => Math.max(0, ...es.map((e) => e.time + e.duration));

// Deterministic engine: the audio clock stays at 0, so each play() starts at 0 and ends after its events' length.
function fakeEngine() {
  const plays: { events: NoteEvent[]; timbre: string }[] = [];
  let state: EngineState = 'ready';
  const listeners = new Set<() => void>();
  const engine: AudioEngine = {
    getState: () => state,
    subscribe(fn) {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
    unlock: async () => {},
    currentTime: () => 0,
    audioTimeAt: () => 0,
    outputLatency: () => 0,
    play(events, timbre) {
      plays.push({ events, timbre });
      return { startsAt: 0, endsAt: end(events), stop: () => {} };
    },
    playNow: vi.fn(),
    stopAll: vi.fn(),
    pianoAvailable: () => true,
    drone: () => ({ set() {}, setGain() {}, stop() {}, stopped: false }),
    attachMedia: () => ({ gain() {}, detach() {} }),
  };
  const setState = (s: EngineState) =>
    act(() => {
      state = s;
      listeners.forEach((fn) => fn());
    });
  return { engine, plays, setState };
}

// Validates like the real log, so an out-of-range record is rejected.
function memoryLog() {
  const records: AttemptRecord[] = [];
  const log = { add: async (a: AttemptRecord) => void records.push(AttemptRecord.parse(a)) } as unknown as AttemptLog;
  return { log, records };
}

const seq = (...seeds: number[]) => {
  let i = 0;
  return () => seeds[i++ % seeds.length]!;
};
const q = (seed: number) => generateDegreeId('deg-1-5-major', PARAMS, seed);
const onset = (seed: number) => q(seed).prompt[0]!.time * 1000; // ms from play() to the prompt note

function setup(seed: () => number, now = () => Date.now(), l = memoryLog(), opts: { anchorMidi?: number; run?: { lesson: string; kind: RunKind } } = {}, plan = PLAN) {
  const e = fakeEngine();
  const hook = renderHook(() => usePracticeSession(plan, { engine: e.engine, log: l.log, now, seed, ...opts }));
  return { ...e, ...l, hook };
}
const finishPrompt = () => act(() => void vi.advanceTimersByTime(10_000));
const flush = () => act(async () => {});
const settleFeedback = () => act(() => void vi.advanceTimersByTime(400)); // next() ignores taps right after answering

describe('usePracticeSession', () => {
  beforeEach(() => {
    setAudioChecked();
    vi.useFakeTimers();
    vi.mocked(requestPersistence).mockClear();
  });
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

  it('answering opens at prompt onset', () => {
    const { hook } = setup(seq(1));
    act(() => void vi.advanceTimersByTime(onset(1) - 1));
    expect(hook.result.current.phase).toBe('listening');
    act(() => void vi.advanceTimersByTime(1));
    expect(hook.result.current.phase).toBe('answering');
  });

  it('skips cadence when key repeats', () => {
    let other = 2;
    while (keyId(q(other).key) !== keyId(q(1).key)) other++;
    const { plays, hook } = setup(seq(1, other));
    finishPrompt();
    act(() => hook.result.current.answer('1'));
    settleFeedback();
    act(() => hook.result.current.next());
    const q2 = q(other);
    expect(plays.at(-1)!.events).toEqual([{ ...q2.prompt[0]!, time: 0 }]);
  });

  it('a compare question in C does not carry its key over: the next degree-id question in C plays its cadence', () => {
    const cmp = { id: 'cmp-test', kind: 'compare' as const, params: { intervals: [2, 2] as [number, number], register: [48, 72] as [number, number], timbres: ['piano' as const] }, questionCount: 1 };
    content.templates.push(cmp);
    try {
      let c = 0;
      while (generate(cmp, c).key!.tonic !== 0) c++;
      let d = 0;
      while (q(d).key.tonic !== 0) d++;
      const { plays, hook } = setup(seq(c, d), undefined, undefined, {}, [{ templateId: 'cmp-test', count: 1 }, { templateId: 'deg-1-5-major', count: 1 }]);
      finishPrompt();
      act(() => hook.result.current.answer('higher'));
      settleFeedback();
      act(() => hook.result.current.next());
      expect(plays.at(-1)!.events).toEqual([...q(d).context, ...q(d).prompt]);
    } finally {
      content.templates.pop();
    }
  });

  it('replay plays the whole question (cadence, then prompt), so it never equals play tonic', () => {
    const { plays, hook, engine } = setup(seq(1, 2));
    finishPrompt();
    act(() => hook.result.current.replay());
    expect(engine.stopAll).toHaveBeenCalled();
    expect(plays.at(-1)!.events).toEqual([...q(1).context, ...q(1).prompt]);
  });

  it('replay during feedback clears the resolution\'s lights', () => {
    const { hook } = setup(seq(1, 2));
    finishPrompt();
    const wrong = q(1).answer === '1' ? '5' : '1';
    act(() => hook.result.current.answer(wrong));
    act(() => hook.result.current.replay());
    act(() => void vi.advanceTimersByTime(500));
    expect(hook.result.current.lit).toBeNull();
  });

  it('correct answer records attempt with correct=true', async () => {
    let t = 1_000;
    const { records, hook, plays } = setup(seq(1), () => t);
    const q1 = q(1);
    act(() => void vi.advanceTimersByTime(onset(1)));
    t += 850;
    act(() => hook.result.current.answer(q1.answer));
    await flush();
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
    expect(requestPersistence).not.toHaveBeenCalled(); // not mid-session: Firefox prompts
    expect(hook.result.current.phase).toBe('feedback');
    expect(plays.at(-1)!.events).toEqual(resolution(q1, q1.answer));
  });

  it('clamps latency to the record limit', async () => {
    let t = 1_000;
    const { records, hook } = setup(seq(1), () => t);
    finishPrompt();
    t += 700_000; // left the tab open
    act(() => hook.result.current.answer('1'));
    await flush();
    expect(records[0]!.latencyMs).toBe(600_000);
  });

  it('interruption while answering replays the question with cadence, latency from the replay', async () => {
    let other = 2;
    while (keyId(q(other).key) !== keyId(q(1).key)) other++;
    let t = 1_000;
    const { records, hook, plays, setState } = setup(seq(1, other), () => t);
    finishPrompt();
    act(() => hook.result.current.answer('1'));
    t += 400;
    act(() => hook.result.current.next());
    finishPrompt();
    expect(hook.result.current.phase).toBe('answering');
    setState('interrupted');
    expect(hook.result.current.phase).toBe('listening');
    t += 60_000; // away
    act(() => hook.result.current.answer('1'));
    setState('ready');
    const q2 = q(other);
    expect(plays.at(-1)!.events).toEqual([...q2.context, ...q2.prompt]); // same key, but the cadence is back
    act(() => void vi.advanceTimersByTime(onset(other)));
    t += 400;
    act(() => hook.result.current.answer('1'));
    await flush();
    expect(records).toHaveLength(2);
    expect(records[1]!.latencyMs).toBe(400);
  });

  it('a failed save is surfaced, not swallowed', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const log = { add: async () => Promise.reject(new Error('QuotaExceededError')) } as unknown as AttemptLog;
    const { hook } = setup(seq(1), undefined, { log, records: [] });
    finishPrompt();
    expect(hook.result.current.saveFailed).toBe(false);
    act(() => hook.result.current.answer('1'));
    await flush();
    expect(hook.result.current.saveFailed).toBe(true);
    err.mockRestore();
  });

  it('wrong answer plays chosen then correct resolution', () => {
    const { hook, plays } = setup(seq(1));
    const q1 = q(1);
    const wrong: Degree = q1.answer === '1' ? '5' : '1';
    finishPrompt();
    act(() => hook.result.current.answer(wrong));
    const mine = resolution(q1, wrong);
    const right = resolution(q1, q1.answer).map((e) => ({ ...e, time: e.time + end(mine) + 0.5 }));
    expect(plays.at(-1)!.events).toEqual([...mine, ...right]);
  });

  it('double tap records one attempt', async () => {
    const { records, hook } = setup(seq(1));
    finishPrompt();
    act(() => {
      hook.result.current.answer('1');
      hook.result.current.answer('5');
    });
    await flush();
    expect(records).toHaveLength(1);
  });

  it('a fast second tap does not skip the feedback', () => {
    const { engine, hook } = setup(seq(1, 2));
    finishPrompt();
    act(() => hook.result.current.answer('1', true));
    act(() => void vi.advanceTimersByTime(399));
    act(() => hook.result.current.next()); // the second tap of a double tap, bubbled to "tap anywhere"
    expect(hook.result.current.phase).toBe('feedback');
    expect(engine.stopAll).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(1));
    act(() => hook.result.current.next());
    expect(hook.result.current.index).toBe(1);
  });

  it('a skill still on piano: its question plays on piano, and the logged params carry that, so the seed replays the question', async () => {
    const asked = generateDegreeId('deg-1-5-major', PARAMS, 1).skillIds[0]!;
    const { records, hook } = setup(seq(1, 2, 3), undefined, undefined, {}, [{ ...PLAN[0]!, pianoOnly: [asked] }]);
    const q1 = generateDegreeId('deg-1-5-major', { ...PARAMS, timbres: ['piano'] }, 1);
    expect(hook.result.current.question).toEqual(q1);
    act(() => void vi.advanceTimersByTime(onset(1)));
    act(() => hook.result.current.answer(q1.answer));
    await flush();
    expect(records[0]!.params).toEqual({ ...PARAMS, timbres: ['piano'] });
    expect(generateDegreeId('deg-1-5-major', records[0]!.params as unknown as DegreeIdParams, records[0]!.seed)).toEqual(q1);
  });

  it('anchor questions: the anchor is the hum target, recorded in the logged params, and a new anchor changes the target', async () => {
    const hum = [{ templateId: 'anchor-hum', count: 2 }];
    const { records, plays, hook } = setup(seq(1, 2), undefined, undefined, { anchorMidi: 40 }, hum);
    expect(hook.result.current.question).toMatchObject({ key: null, context: [], prompt: [{ midi: 40 }], answer: 'E' });
    expect(hook.result.current.phase).toBe('answering'); // nothing to hear before Reveal
    act(() => hook.result.current.reveal());
    expect(plays.at(-1)!.events.map((e) => e.midi)).toEqual([40]);
    act(() => void vi.advanceTimersByTime(400));
    act(() => hook.result.current.answer('nailed'));
    await flush();
    expect(records[0]).toMatchObject({ params: { anchor: true, anchorMidi: 40 }, key: '-', correct: null, selfGrade: 'nailed' });
    expect(setup(seq(1), undefined, undefined, { anchorMidi: 60 }, hum).hook.result.current.question.prompt[0]!.midi).toBe(60);
  });

  it('tonic-name: the feedback plays home, then the anchor', async () => {
    const { records, plays, hook } = setup(seq(5), undefined, undefined, { anchorMidi: 60 }, [{ templateId: 'tonic-name-all', count: 1 }]);
    const q = hook.result.current.question;
    finishPrompt();
    act(() => hook.result.current.answer(q.answer));
    await flush();
    expect(records[0]).toMatchObject({ params: { anchorMidi: 60 }, correct: true, skillIds: ['anchor.tonic-name'] });
    expect(plays.at(-1)!.events.map((e) => e.midi)).toEqual([60 + fromAnchor(q.tonicMidi!, 60), 60]);
  });

  it('records the timbre actually played: synth when the piano is unavailable', async () => {
    let seed = 1;
    while (q(seed).timbre !== 'piano') seed++;
    const { engine, records, hook } = setup(seq(seed));
    engine.pianoAvailable = () => false;
    finishPrompt();
    act(() => hook.result.current.answer('1'));
    await flush();
    expect(records[0]!.timbre).toBe('synth');
  });

  it('ignores answers before the prompt starts', async () => {
    const { records, hook } = setup(seq(1));
    act(() => hook.result.current.answer('1'));
    await flush();
    expect(records).toHaveLength(0);
  });

  it('summary after last question', async () => {
    const seeds = Array.from({ length: 20 }, (_, i) => i + 1);
    const { records, hook } = setup(seq(...seeds));
    for (let i = 0; i < 20; i++) {
      expect(hook.result.current.index).toBe(i);
      finishPrompt();
      act(() => hook.result.current.answer('1'));
      settleFeedback();
      if (i === 19) expect(requestPersistence).not.toHaveBeenCalled();
      act(() => hook.result.current.next());
    }
    await flush();
    expect(hook.result.current.phase).toBe('summary');
    expect(requestPersistence).toHaveBeenCalledTimes(1); // at the summary, not mid-question
    expect(records).toHaveLength(20);
    const ones = seeds.filter((s) => q(s).answer === '1').length;
    // Home or fifth is one ability: every answer counts for it.
    expect(hook.result.current.results).toEqual([{ skillId: 'home.1-vs-5', correct: ones, total: 20, hummed: 0, nailed: 0, close: 0 }]);
  });

  it('select previews the note without answering', () => {
    const { engine, hook } = setup(seq(1), undefined, undefined, {}, [{ templateId: 'deg-1-5-major', count: 5 }]);
    finishPrompt();
    act(() => hook.result.current.select('5'));
    const q1 = q(1);
    expect(engine.playNow).toHaveBeenCalledWith(degreeToMidi(q1.key, '5', q1.tonicMidi), q1.timbre);
    expect(hook.result.current.selected).toBe('5');
    expect(hook.result.current.phase).toBe('answering');
  });

  it('answering stops a running preview before the feedback; a note struck by the pad rings on', () => {
    const { engine, hook } = setup(seq(1), undefined, undefined, {}, [{ templateId: 'deg-1-5-major', count: 5 }]);
    const stopAll = vi.mocked(engine.stopAll);
    finishPrompt();
    act(() => hook.result.current.select('5'));
    stopAll.mockClear();
    const play = engine.play.bind(engine);
    let stopsBeforeFeedback = -1;
    engine.play = (es, t) => ((stopsBeforeFeedback = stopAll.mock.calls.length), play(es, t));
    act(() => hook.result.current.answer('5'));
    engine.play = play;
    expect(stopAll).toHaveBeenCalledOnce();
    expect(stopsBeforeFeedback).toBe(1);
    settleFeedback();
    act(() => hook.result.current.next());
    finishPrompt();
    stopAll.mockClear();
    act(() => hook.result.current.answer('1', true));
    expect(stopAll).not.toHaveBeenCalled();
  });

  it('the plan sets the number of questions', () => {
    const { hook } = setup(seq(1), undefined, undefined, {}, [{ templateId: 'deg-1-5-major', count: 10 }]);
    expect(hook.result.current.total).toBe(10);
  });

  it('a two-item plan alternates templates and reports results for every skill asked', async () => {
    const plan = [
      { templateId: 'deg-1-5-major', count: 2 },
      { templateId: 'deg-1-3-5-major', count: 2 },
    ];
    const { records, hook } = setup(seq(1, 2, 3, 4), undefined, undefined, {}, plan);
    expect(hook.result.current.total).toBe(4);
    const asked: string[] = [];
    for (let i = 0; i < 4; i++) {
      finishPrompt();
      asked.push(...hook.result.current.question.skillIds);
      act(() => hook.result.current.answer(hook.result.current.question.answer));
      settleFeedback();
      act(() => hook.result.current.next());
    }
    await flush();
    expect(records.map((r) => r.templateId)).toEqual(['deg-1-5-major', 'deg-1-3-5-major', 'deg-1-5-major', 'deg-1-3-5-major']);
    const skills = ['home.1-vs-5', 'degree.1.major', 'degree.3.major', 'degree.5.major'].filter((s) => asked.includes(s));
    expect(hook.result.current.results).toEqual(
      skills.map((skillId) => {
        const total = asked.filter((s) => s === skillId).length;
        return { skillId, correct: total, total, hummed: 0, nailed: 0, close: 0 };
      }),
    );
  });

  it('a test of a keyed lesson never asks two questions in a row in one key, over 4 keys or more', async () => {
    const lesson = content.lessons.find((l) => l.id === 'home-1-3-5')!;
    let n = 0;
    const { hook } = setup(() => ++n, undefined, undefined, { run: { lesson: lesson.id, kind: 'test' } }, runPlan(lesson, 'test', []));
    expect(hook.result.current.total).toBe(20);
    const keys: string[] = [];
    for (let i = 0; i < 20; i++) {
      finishPrompt();
      keys.push(keyId(hook.result.current.question.key!));
      act(() => hook.result.current.answer(hook.result.current.question.answer));
      settleFeedback();
      act(() => hook.result.current.next());
    }
    await flush();
    keys.slice(1).forEach((k, i) => expect(k).not.toBe(keys[i]));
    expect(new Set(keys).size).toBeGreaterThanOrEqual(4);
  });
});
