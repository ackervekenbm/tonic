// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { act, fireEvent, render, screen, within } from '@testing-library/react';
import type { NoteEvent } from '@tonic/engine';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

const fake = vi.hoisted(() => ({
  getState: () => 'ready',
  subscribe: () => () => {},
  unlock: async () => {},
  currentTime: () => 0, outputLatency: () => 0,
  play: vi.fn((es: NoteEvent[]) => ({ startsAt: 0, endsAt: Math.max(...es.map((e) => e.time + e.duration)), stop() {} })),
  playNow: vi.fn(),
  stopAll() {},
  pianoAvailable: () => true,
}));
const records = vi.hoisted(() => [] as { templateId: string; correct: boolean | null; answer: string }[]);
vi.mock('../src/lib/audio', () => ({ audio: fake, useAudioState: () => 'ready' }));
const log = vi.hoisted(() => ({ add: async (a: never) => void records.push(a), all: async () => [...records], subscribe: () => () => {} }));
vi.mock('../src/components/Shell', () => ({ useAttemptLog: () => log, useFirstPull: () => true }));
vi.mock('../src/lib/auth', () => ({ useSession: () => ({ data: { user: { id: 'u1' } } }) }));
// Every question from seed 7, so the test knows the phrase.
vi.mock('@tonic/engine', async (orig) => ({ ...(await orig<object>()), newSeed: () => 7 }));

import { I18nProvider } from '@lingui/react';
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { generate, noteOctave, type DictationParams, type DictationQuestion } from '@tonic/engine';
import { Spoken } from '../src/components/Spoken';
import { ANSWER_UI, COACH, SOUND, type AnswerProps } from '../src/exercises/registry';
import { i18n } from '../src/i18n';
import { setAudioChecked } from '../src/lib/audioCheck';
import { content } from '../src/practice/usePracticeSession';
import { _resetSeen } from '../src/progress/seen';
import { Route as Practice } from '../src/routes/practice';

const params: DictationParams = { length: [16, 16], degrees: ['1', '2', '3', '4', '5', '6', '7'], start: 'any', maxLeap: 3, register: [48, 76], timbres: ['piano'], skill: 'melody.long' };
const q = generate({ id: 'dict-t', kind: 'dictation', params }, 7) as DictationQuestion;
// The phrase with note 7 changed.
const other = (d: string) => (d === '1' ? '2' : '1');
const wrong = q.notes.map((d, i) => (i === 6 ? other(d) : d));

beforeAll(() => {
  content.skills.push({ id: 'melody.long', title: 'Long phrases', mastery: 'ear' });
  content.templates.push({ id: 'dict-t', kind: 'dictation', params, questionCount: 1 });
  content.lessons.push({ id: 'dict-lesson', title: 'Dictation', pages: [], exercises: ['dict-t'], skills: ['melody.long'] });
});

const ui = (p: Partial<AnswerProps> = {}, question: DictationQuestion = q) => {
  const Answer = ANSWER_UI.dictation;
  const fns = { onAnswer: vi.fn(), onReplay: vi.fn(), onTonic: vi.fn() };
  render(
    <I18nProvider i18n={i18n}>
      <Answer q={question} phase="answering" selected={null} chosen={null} correct={null} lit={null} {...fns} {...p} />
    </I18nProvider>,
  );
  return fns;
};
const type = (ds: string[]) => ds.forEach((key) => fireEvent.keyDown(window, { key }));

describe('dictation answer', () => {
  it('slots fill from the pad (each tap previews), Check waits for every slot; Backspace, rewrite and Enter', () => {
    const short = generate({ id: 's', kind: 'dictation', params: { ...params, length: [3, 3], degrees: ['1', '2', '3'], maxLeap: 2 } }, 2) as DictationQuestion;
    const { onAnswer, onReplay, onTonic } = ui({}, short);
    const check = screen.getByRole('button', { name: 'Check' });
    expect(screen.getAllByRole('button', { name: /^Note \d: empty$/ })).toHaveLength(3);
    // At least 44 px each (size-11), a comfortable target.
    expect(screen.getAllByRole('button', { name: /^Note \d: empty$/ }).every((b) => b.className.includes('size-11'))).toBe(true);
    expect(screen.queryByRole('button', { name: 'Degree 4' })).toBeNull();
    fake.playNow.mockClear();
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Degree 3' }), { button: 0 });
    // In the octave nearest the phrase's first note, as Play yours places it.
    const three = short.tonicMidi + 4;
    expect(fake.playNow.mock.calls[0]![0]).toBe(three + 12 * Math.round((short.prompt[0]!.midi - three) / 12));
    type(['4', '2']); // 4 is not in the set
    expect(check).toBeDisabled();
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(onAnswer).not.toHaveBeenCalled();
    type(['1']);
    expect(check).toBeEnabled();
    type(['Backspace', '3']);
    expect(screen.getByText('Note 3 of 3: 3')).toBeInTheDocument(); // the polite live region
    // Backspace in rewrite clears the picked slot, which stays picked.
    fireEvent.click(screen.getByRole('button', { name: 'Note 1: 3, tap to change' }));
    type(['Backspace']);
    expect(screen.getByRole('button', { name: 'Note 1: empty' })).toHaveAttribute('aria-current', 'true');
    expect(screen.getByRole('button', { name: 'Note 3: 3, tap to change' })).toBeInTheDocument();
    expect(check).toBeDisabled();
    type(['2']);
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(onAnswer).toHaveBeenCalledWith('2-2-3');
    type([' ', 't']);
    expect(onReplay).toHaveBeenCalledOnce();
    expect(onTonic).toHaveBeenCalledOnce();
  });

  it('in minor the slots show ♭3 in degree 3\'s colour, said "flat 3", and the feedback names it ♭3', () => {
    const minor = generate({ id: 'm', kind: 'dictation', params: { ...params, length: [3, 3], degrees: ['1', '2', '3'], maxLeap: 2, mode: 'minor' } }, 2) as DictationQuestion;
    ui({}, minor);
    fireEvent.keyDown(window, { key: '3' });
    const slot = screen.getByRole('button', { name: 'Note 1: flat 3, tap to change' });
    expect(slot).toHaveTextContent('♭3');
    expect(slot.querySelector<HTMLElement>('[role="img"]')!.style.backgroundColor).toBe('var(--degree-3)');
    expect(COACH.dictation.name!(minor.answer, minor).replace(/[\u0323\u0307]/g, '')).toBe(minor.notes.map((d) => (d === '3' ? '♭3' : d)).join(' '));
  });

  it('"it was …" marks the phrase\'s low and high notes with a dot, read "low 5" and "high 1"', () => {
    const marks = q.notes.map((_, i) => noteOctave(q, i));
    expect(marks).toContain(-1); // seed 7 goes below home
    const name = COACH.dictation.name!(q.answer, q);
    expect(name.split(' ').map((x) => (x.endsWith('\u0323') ? -1 : x.endsWith('\u0307') ? 1 : 0))).toEqual(marks);
    render(<I18nProvider i18n={i18n}><p data-testid="s"><Spoken text={'5\u0323 1 ♭7\u0307 ♭3'} /></p></I18nProvider>);
    expect(screen.getByTestId('s')).toHaveTextContent('low 5');
    expect(screen.getByTestId('s')).toHaveTextContent('high flat 7');
    expect(screen.getByTestId('s')).toHaveTextContent('flat 3');
  });

  it('feedback lines yours up with the phrase: a missed note gets its own slot, the notes after it stay right', () => {
    // Note 3 left out, and an extra note at the end so all 16 slots are full.
    const mine = [...q.notes.filter((_, i) => i !== 2), q.notes[15] === '1' ? '2' : '1'];
    ui({ phase: 'feedback', chosen: mine.join('-'), correct: false });
    const items = within(screen.getByRole('list', { name: 'Your phrase' })).getAllByRole('listitem');
    expect(items).toHaveLength(17);
    expect(items.map((x) => x.dataset.result).filter((r) => r !== 'right')).toEqual(['missed', 'wrong']);
    expect(items[2]).toHaveAttribute('data-result', 'missed');
    const low = (i: number) => (noteOctave(q, i) < 0 ? `low ${q.notes[i]}` : noteOctave(q, i) > 0 ? `high ${q.notes[i]}` : q.notes[i]);
    expect(items[2]).toHaveTextContent(`A note you missed, between notes 2 and 3: ${low(2)}`);
    expect(items[16]).toHaveTextContent(`Note 16: you wrote ${mine[15]}, an extra note`);
    expect(within(items[16]!).getByText('extra')).toBeInTheDocument(); // a visible cue too
    // Right notes are said with the phrase's octave, and badged with it.
    const at = q.notes.findIndex((_, i) => i > 2 && noteOctave(q, i) !== 0);
    expect(items[at]).toHaveTextContent(`Note ${at}: ${low(at)}, right`);
    expect(items[at]!.querySelector('[role="img"]')).toHaveAccessibleName(`Degree ${low(at)}`);
    expect(COACH.dictation.explain(q, q.answer, mine.join('-'))).toMatch(/^15 of 16 notes right/);
    // Feedback lights by place in yours, then in the phrase, whatever the lengths.
    expect(SOUND.dictation!.lit(q, 0, 14, '1-2-3')).toBe('phrase:11');
  });

  it('coach lines: the note count and how many were right', () => {
    expect(COACH.dictation.ask(q, false)).toBe('Write the phrase: 16 notes');
    expect(COACH.dictation.explain(q, q.answer, wrong.join('-'))).toMatch(/^15 of 16 notes right\. Play yours/);
    expect(COACH.dictation.explain(q, q.answer, q.answer)).toMatch(/^All 16 notes right/);
    expect(SOUND.dictation!.feedback(q, wrong.join('-'), false)).toHaveLength(32);
    expect(SOUND.dictation!.feedback(q, q.answer, true)).toHaveLength(16);
  });
});

async function open(practised: boolean) {
  vi.stubGlobal('scrollTo', vi.fn());
  records.length = 0;
  localStorage.clear();
  _resetSeen();
  setAudioChecked();
  localStorage.setItem('tonic.seen.u1', JSON.stringify(['dict-lesson']));
  // A full practice round before: this one is plain.
  if (practised) records.push({ templateId: 'dict-t', skillIds: ['melody.long'], params: { run: 'r0', runKind: 'practice', lesson: 'dict-lesson', runSize: 1 }, correct: true, selfGrade: null, answer: q.answer, clientTs: new Date(0).toISOString() } as never);
  const root = createRootRoute();
  const app = createRoute({ getParentRoute: () => root, id: '_app' });
  const practice = createRoute({ getParentRoute: () => app, path: '/practice/$lessonId', component: Practice.options.component });
  const router = createRouter({
    routeTree: root.addChildren([app.addChildren([practice])]),
    history: createMemoryHistory({ initialEntries: ['/practice/dict-lesson'] }),
  });
  render(
    <I18nProvider i18n={i18n}>
      <RouterProvider router={router as never} />
    </I18nProvider>,
  );
  await act(async () => {});
}

describe('dictation in the player', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('Review Focus 3: 16 notes with note 7 wrong shows one ✗ at slot 7, logs one wrong attempt, Play yours plays 16 notes', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await open(true);
    await act(async () => void vi.advanceTimersByTime(20_000));
    expect(screen.getByRole('status')).toHaveTextContent('Write the phrase: 16 notes');
    fake.play.mockClear();
    type([...wrong, 'Enter']);
    expect(fake.play.mock.calls[0]![0]).toHaveLength(32); // yours, then the phrase
    const slots = within(screen.getByRole('list', { name: 'Your phrase' })).getAllByRole('listitem');
    expect(slots.map((s) => s.dataset.result).filter((r) => r === 'wrong')).toHaveLength(1);
    expect(slots[6]).toHaveAttribute('data-result', 'wrong');
    expect(slots[6]).toHaveTextContent(`Note 7: you wrote ${wrong[6]}, it was ${q.notes[6]}`);
    expect(screen.getByRole('status')).toHaveTextContent('15 of 16 notes right.');
    // The last note entered isn't left in the live region: the result list says each note now.
    expect(screen.queryByText(/^Note 16 of 16/)).toBeNull();
    // The heading puts the phrase on its own line, a span per note (so dotted ones space evenly).
    expect(screen.getByRole('status')).toHaveTextContent(/^Not quite: it was/);
    // On a phone the disabled pad gives its room to the result.
    expect(screen.getByRole('button', { name: 'Degree 1' }).closest('.max-sm\\:hidden')).not.toBeNull();
    await act(async () => {});
    expect(records.slice(1)).toEqual([expect.objectContaining({ templateId: 'dict-t', correct: false, answer: wrong.join('-') })]);
    // The second tap of a double tap on Check: ignored.
    fake.play.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Play the phrase' }));
    expect(fake.play).not.toHaveBeenCalled();
    // The feedback lights your note 3 at its time (1 s).
    await act(async () => void vi.advanceTimersByTime(1100));
    expect(slots[2]).toHaveAttribute('data-playing');
    const yours = screen.getByRole('button', { name: 'Play yours' });
    fireEvent.pointerDown(yours, { button: 0 });
    fireEvent.click(yours);
    // Each written degree in the octave nearest the phrase's note at that place.
    const near = (d: string, i: number) => { const m = q.tonicMidi + [0, 2, 4, 5, 7, 9, 11][Number(d) - 1]!; return m + 12 * Math.round((q.prompt[i]!.midi - m) / 12); };
    expect(fake.play.mock.calls[0]![0].map((e) => e.midi)).toEqual(wrong.map(near));
    expect(wrong.map(near).filter((m, i) => i !== 6)).toEqual(q.prompt.map((e) => e.midi).filter((m, i) => i !== 6));
    await act(async () => void vi.advanceTimersByTime(500));
    expect(slots[1]).toHaveAttribute('data-playing');
    await act(async () => void vi.advanceTimersByTime(500));
    expect(slots[2]).toHaveAttribute('data-playing');
    expect(slots[1]).not.toHaveAttribute('data-playing');
    // The phrase rings note 7's correct badge at 3 s.
    fireEvent.click(screen.getByRole('button', { name: 'Play the phrase' }));
    await act(async () => void vi.advanceTimersByTime(3100));
    expect(slots[6]!.querySelector('[data-playing]')).toBeInTheDocument();
    expect(document.querySelectorAll('[data-playing]')).toHaveLength(1);
    // Still on the feedback: the tap did not continue.
    expect(screen.getByRole('button', { name: 'Play the phrase' })).toBeInTheDocument();
    // Enter on a focused feedback control is that control's: it doesn't continue.
    const phrase = screen.getByRole('button', { name: 'Play the phrase' });
    phrase.focus();
    fireEvent.keyDown(phrase, { key: 'Enter' });
    await act(async () => void vi.advanceTimersByTime(500));
    expect(screen.getByRole('button', { name: 'Play the phrase' })).toBeInTheDocument();
  });

  it('the first practice round guides the slots and logs each answer', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await open(false);
    expect(screen.getByText('Practice · 1/10')).toBeInTheDocument();
    for (let i = 0; i < 5; i++) {
      await act(async () => void vi.advanceTimersByTime(20_000));
      if (i === 0) expect(screen.getByText(/Write the phrase in the slots/)).toBeInTheDocument();
      type([...q.notes, 'Enter']);
      expect(screen.getByRole('status')).toHaveTextContent('All 16 notes right');
      await act(async () => void vi.advanceTimersByTime(400));
      fireEvent.pointerDown(screen.getByText('Tap anywhere to continue'), { button: 0 });
    }
    await act(async () => {});
    expect(records).toHaveLength(5);
  });
});
