// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { act, fireEvent, render, screen } from '@testing-library/react';
import type { NoteEvent } from '@tonic/engine';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

// A kind the player has never heard of, registered only here: the player must run it from the registries alone.
const fake = vi.hoisted(() => ({
  getState: () => 'ready',
  subscribe: () => () => {},
  unlock: async () => {},
  currentTime: () => 0, outputLatency: () => 0,
  play: vi.fn((es: NoteEvent[]) => ({ startsAt: 0, endsAt: Math.max(...es.map((e) => e.time + e.duration)), stop() {} })),
  playNow() {},
  stopAll() {},
  pianoAvailable: () => true,
}));
const records = vi.hoisted(() => [] as unknown[]);
vi.mock('../src/lib/audio', () => ({ audio: fake, useAudioState: () => 'ready' }));
const log = vi.hoisted(() => ({ add: async (a: unknown) => void records.push(a), all: async () => [...records], subscribe: () => () => {} }));
vi.mock('../src/components/Shell', () => ({ useAttemptLog: () => log, useFirstPull: () => true }));
vi.mock('../src/lib/auth', () => ({ useSession: () => ({ data: { user: { id: 'u1' } } }) }));

import { I18nProvider } from '@lingui/react';
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { KIND_REGISTRY } from '@tonic/engine';
import { ANSWER_UI, COACH } from '../src/exercises/registry';
import { i18n } from '../src/i18n';
import { setAudioChecked } from '../src/lib/audioCheck';
import { content } from '../src/practice/usePracticeSession';
import { _resetSeen } from '../src/progress/seen';
import { Route as Practice } from '../src/routes/practice';

beforeAll(() => {
  const note = (time: number) => ({ midi: 60, time, duration: 1, velocity: 0.8 });
  (KIND_REGISTRY as unknown as Record<string, unknown>)['test-kind'] = {
    version: 1,
    generate: (templateId: string, params: object, seed: number) => ({
      kind: 'test-kind', templateId, generatorVersion: 1, seed, params, key: null, tonicMidi: null, timbre: null,
      context: [note(0)], prompt: [note(1.5)], skillIds: ['test.skill'], answer: 'yes',
    }),
    grade: (q: { answer: string }, a: string) => a === q.answer,
  };
  (ANSWER_UI as unknown as Record<string, unknown>)['test-kind'] = ({ onAnswer, phase }: { onAnswer(a: string): void; phase: string }) => (
    <button type="button" disabled={phase !== 'answering'} onClick={() => onAnswer('yes')}>
      Yes
    </button>
  );
  (COACH as unknown as Record<string, unknown>)['test-kind'] = {
    first: () => ({ listening: 'Listen up.', answering: 'Say yes.' }),
    ask: () => 'Yes or no?',
    explain: () => 'It was yes.',
  };
  content.skills.push({ id: 'test.skill', title: 'Test skill', mastery: 'ear' });
  content.templates.push({ id: 'test-t', kind: 'test-kind', params: {}, questionCount: 3 } as never);
  content.lessons.push({ id: 'test-lesson', title: 'Test lesson', pages: [], exercises: ['test-t'], skills: ['test.skill'] });
  content.skills.push({ id: 'notes.naturals', title: 'Names', mastery: 'theory' });
  content.templates.push({ id: 'names-t', kind: 'note-name', params: { set: 'naturals', range: [48, 71] }, questionCount: 3 });
  content.lessons.push({ id: 'names-lesson', title: 'Names lesson', pages: [], exercises: ['names-t'], skills: ['notes.naturals'] });
  for (const c of ['I', 'IV', 'V']) content.skills.push({ id: `chord.${c.toLowerCase()}.major`, title: c, mastery: 'ear' });
  content.templates.push({ id: 'chords-t', kind: 'chord-id', params: { chords: ['I', 'IV', 'V'], register: [48, 72], timbres: ['piano'] }, questionCount: 3 });
  content.skills.push({ id: 'mode.major-minor', title: 'Tell major from minor', mastery: 'ear' });
  content.templates.push({ id: 'modes-t', kind: 'mode-id', params: { modes: ['major', 'minor'], material: 'cadence', register: [48, 76], timbres: ['piano'] }, questionCount: 3 });
  content.lessons.push({ id: 'modes-lesson', title: 'Modes lesson', pages: [], exercises: ['modes-t'], skills: ['mode.major-minor'] });
  for (const m of ['up-whole', 'to-relative-minor']) content.skills.push({ id: `modulation.${m}`, title: m, mastery: 'ear' });
  content.templates.push({ id: 'mod-t', kind: 'modulation', params: { moves: ['up-whole', 'to-relative-minor'], bpm: [90, 90], style: 'pop', timbres: ['piano'] }, questionCount: 3 } as never);
  content.lessons.push({ id: 'mod-lesson', title: 'Modulation lesson', pages: [], exercises: ['mod-t'], skills: ['modulation.up-whole', 'modulation.to-relative-minor'] });
  content.lessons.push({ id: 'chords-lesson', title: 'Chords lesson', pages: [], exercises: ['chords-t'], skills: ['chord.i.major', 'chord.iv.major', 'chord.v.major'] });
});

async function open(seen: boolean, lessonId = 'test-lesson') {
  vi.stubGlobal('scrollTo', vi.fn());
  records.length = 0;
  localStorage.clear();
  _resetSeen();
  setAudioChecked();
  if (seen) localStorage.setItem('tonic.seen.u1', JSON.stringify([lessonId]));
  const root = createRootRoute();
  const app = createRoute({ getParentRoute: () => root, id: '_app' });
  const practice = createRoute({ getParentRoute: () => app, path: '/practice/$lessonId', component: Practice.options.component });
  const learn = createRoute({ getParentRoute: () => root, path: '/learn', component: () => 'learn page' });
  const lesson = createRoute({ getParentRoute: () => root, path: '/learn/$lessonId', component: () => 'lesson page' });
  const router = createRouter({
    routeTree: root.addChildren([app.addChildren([practice]), learn, lesson]),
    history: createMemoryHistory({ initialEntries: [`/practice/${lessonId}`] }),
  });
  render(
    <I18nProvider i18n={i18n}>
      <RouterProvider router={router as never} />
    </I18nProvider>,
  );
  await act(async () => {});
  return router;
}

describe('a new exercise kind in the player', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('an unseen lesson of the kind opens its lesson page first', async () => {
    const router = await open(false);
    expect(await screen.findByText('lesson page')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/learn/test-lesson');
  });

  it('its warm-up plays through on the registered UI and logs nothing', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await open(true);
    expect(screen.getByText(/Warm-up/)).toBeInTheDocument();
    for (let i = 0; i < 5; i++) {
      await act(async () => void vi.advanceTimersByTime(10_000));
      expect(screen.getByRole('status')).toHaveTextContent('Yes or no?');
      // No preview sound: a tap commits, so there is no Check; no key, so no Play tonic.
      expect(screen.queryByRole('button', { name: 'Check' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Play tonic' })).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Yes' }));
      expect(screen.getByRole('status')).toHaveTextContent('Correct');
      expect(screen.getByRole('status')).toHaveTextContent('It was yes.');
      expect(screen.getByRole('status')).not.toHaveTextContent('Key:');
      await act(async () => void vi.advanceTimersByTime(400));
      fireEvent.pointerDown(screen.getByText('Tap anywhere to continue'), { button: 0 });
    }
    expect(await screen.findByText(/Warm-up done/)).toBeInTheDocument();
    expect(records).toHaveLength(0);
  });

  it('note-name: silent, so it opens on the question; no Replay or Play tonic; keys 1–4 answer', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await open(true, 'names-lesson');
    for (let i = 0; i < 5; i++) {
      await act(async () => void vi.advanceTimersByTime(10));
      expect(screen.getByRole('status')).toHaveTextContent('Which note has the dot?');
      expect(screen.queryByRole('button', { name: 'Replay' })).toBeNull();
      expect(screen.queryByRole('button', { name: 'Play tonic' })).toBeNull();
      expect(screen.getAllByRole('button', { name: /^Marked key: / })).toHaveLength(1);
      fireEvent.keyDown(window, { key: '1' });
      expect(screen.getByRole('status')).toHaveTextContent(/That key is [A-G]\./);
      await act(async () => void vi.advanceTimersByTime(400));
      fireEvent.pointerDown(screen.getByText('Tap anywhere to continue'), { button: 0 });
    }
    expect(await screen.findByText(/Warm-up done/)).toBeInTheDocument();
    expect(records).toHaveLength(0);
    expect(fake.play.mock.calls.some(([es]) => es.length === 1)).toBe(true); // the marked key, heard after answering
  });

  it('chord-id warm-up: Replay and Play tonic; a tap previews the chord, Check commits', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await open(true, 'chords-lesson');
    await act(async () => void vi.advanceTimersByTime(10_000));
    expect(screen.getByRole('status')).toHaveTextContent('Which chord was it?');
    expect(screen.getByRole('button', { name: 'Replay' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Play tonic' })).toBeInTheDocument();
    // The player's keys work on a kind whose answer UI has no T: T plays home, Space replays the whole question.
    const playNow = vi.spyOn(fake, 'playNow');
    fireEvent.keyDown(window, { key: 't' });
    expect(playNow).toHaveBeenCalledTimes(1);
    fake.play.mockClear();
    fireEvent.keyDown(window, { key: ' ' });
    expect(fake.play).toHaveBeenCalledTimes(1);
    expect(fake.play.mock.calls[0]![0].length).toBeGreaterThan(4); // the cadence and the chord
    await act(async () => void vi.advanceTimersByTime(10_000));
    fake.play.mockClear();
    fireEvent.pointerDown(screen.getByRole('button', { name: 'IV' }), { button: 0 });
    expect(fake.play.mock.calls[0]![0]).toHaveLength(4);
    expect(screen.getByRole('status')).toHaveTextContent('Which chord was it?');
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(screen.getByRole('status')).toHaveTextContent(/Correct|Not quite/);
    expect(screen.getByRole('status')).toHaveTextContent(/is built on/);
  });

  it('mode-id warm-up: the whole cadence each time, Major or Minor by key; logs nothing', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fake.play.mockClear();
    await open(true, 'modes-lesson');
    for (let i = 0; i < 5; i++) {
      await act(async () => void vi.advanceTimersByTime(10_000));
      expect(fake.play.mock.calls[0]![0]).toHaveLength(20); // four cadence chords and the held home chord
      expect(screen.getByRole('status')).toHaveTextContent('Was it major or minor?');
      expect(screen.getByRole('button', { name: 'Replay' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Check' })).toBeNull();
      fireEvent.keyDown(window, { key: 'm' });
      expect(screen.getByRole('status')).toHaveTextContent(/Correct|Not quite/);
      expect(screen.getByRole('status')).toHaveTextContent(/(Major has a bright 3|Minor has a ♭3flat 3)/);
      await act(async () => void vi.advanceTimersByTime(400));
      fake.play.mockClear();
      fireEvent.pointerDown(screen.getByText('Tap anywhere to continue'), { button: 0 });
    }
    expect(await screen.findByText(/Warm-up done/)).toBeInTheDocument();
    expect(records).toHaveLength(0);
  });

  it('modulation feedback names both keys and the move mid-sentence; a wrong pick keeps full-strength text', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    fake.play.mockClear();
    await open(true, 'mod-lesson');
    await act(async () => void vi.advanceTimersByTime(60_000));
    const prompt = JSON.stringify(fake.play.mock.calls[0]![0]);
    const relative = screen.getByRole('button', { name: 'To the relative minor' });
    const whole = screen.getByRole('button', { name: 'Up a whole step' });
    // A warm-up tap previews its move: the one that sounds like the question is right, so pick the other.
    fireEvent.pointerDown(relative, { button: 0 });
    const wrong = JSON.stringify(fake.play.mock.calls.at(-1)![0]) === prompt ? whole : relative;
    fireEvent.pointerDown(wrong, { button: 0 });
    fireEvent.click(screen.getByRole('button', { name: 'Check' }));
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent(/Not quite: it was (up a whole step|to the relative minor)/);
    expect(status).toHaveTextContent(/From [A-G][♯♭]? major to [A-G][♯♭]? (major|minor)/);
    expect(status).not.toHaveTextContent('Key:');
    expect(wrong).toHaveAttribute('data-result', 'wrong');
    expect(wrong.className).not.toMatch(/\bopacity-\d/);
    expect(wrong).toHaveTextContent('Your answer');
    // The warm-up's "Play" hint leaves the cards once answered.
    expect(relative).not.toHaveTextContent('Play');
  });
});
