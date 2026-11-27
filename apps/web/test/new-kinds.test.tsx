import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/lib/audio', () => ({ audio: { playNow: () => {} } }));

import { I18nProvider } from '@lingui/react';
import { generate, type CompareParams, type NoteNameParams, type Question } from '@tonic/engine';
import { ANSWER_UI, COACH, SOUND, type AnswerProps } from '../src/exercises/registry';
import { i18n } from '../src/i18n';
import { setNotation } from '../src/lib/notation';

const compare = generate({ id: 'c', kind: 'compare', params: { intervals: [5, 5], register: [48, 72], timbres: ['piano'] } satisfies CompareParams }, 1);
const step = generate({ id: 's', kind: 'step-size', params: { register: [48, 72], timbres: ['piano'] } }, 1);
const names = (set: NoteNameParams['set'], seed = 1) => generate({ id: 'n', kind: 'note-name', params: { set, range: [48, 71] } }, seed);

const ui = (q: Question, p: Partial<AnswerProps> = {}) => {
  const Answer = ANSWER_UI[q.kind];
  const onAnswer = vi.fn();
  const onReplay = vi.fn();
  render(
    <I18nProvider i18n={i18n}>
      <Answer q={q} phase="answering" onAnswer={onAnswer} onReplay={onReplay} onTonic={() => {}} selected={null} chosen={null} correct={null} lit={null} {...p} />
    </I18nProvider>,
  );
  return { onAnswer, onReplay };
};

beforeEach(() => localStorage.clear());

describe('compare and step-size answers', () => {
  it('compare: Higher and Lower answer by tap, 1/2 and ←/→; Space replays', () => {
    const { onAnswer, onReplay } = ui(compare);
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Higher', 'Lower']);
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Higher' }), { button: 0 });
    fireEvent.keyDown(window, { key: '2' });
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    fireEvent.keyDown(window, { key: ' ' });
    expect(onAnswer.mock.calls.map((c) => c[0])).toEqual(['higher', 'lower', 'higher', 'lower']);
    expect(onReplay).toHaveBeenCalledOnce();
  });

  it('step-size: Half step and Whole step', () => {
    const { onAnswer } = ui(step);
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Whole step' }), { button: 0 });
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Half step' }), { button: 0 });
    expect(onAnswer.mock.calls.map((c) => c[0])).toEqual(['whole', 'half']);
  });

  it('answers nothing outside the answering phase', () => {
    const { onAnswer } = ui(compare, { phase: 'listening' });
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Higher' }), { button: 0 });
    fireEvent.keyDown(window, { key: '1' });
    expect(onAnswer).not.toHaveBeenCalled();
  });

  it('step-size names black keys with one spelling: sharps going up, flats going down', () => {
    const at = (a: number, b: number) => ({ ...step, prompt: [{ ...step.prompt[0]!, midi: a }, { ...step.prompt[1]!, midi: b }] });
    expect(COACH['step-size'].explain(at(61, 63), 'whole')).toBe('C♯ to D♯ is a whole step: one key between them.');
    expect(COACH['step-size'].explain(at(63, 61), 'whole')).toBe('E♭ to D♭ is a whole step: one key between them.');
    expect(COACH['step-size'].explain(at(64, 65), 'half')).toBe('E to F is a half step: no key between them.');
    setNotation('fixed-do');
    expect(COACH['step-size'].explain(at(66, 64), 'whole')).toBe('sol♭ to mi is a whole step: one key between them.');
  });

  it('feedback replays the two notes from 0 and explains the interval', () => {
    expect(SOUND.compare!.feedback(compare, 'lower', false).map((e) => [e.midi, e.time])).toEqual(compare.prompt.map((e, i) => [e.midi, i ? 0.9 : 0]));
    expect(COACH.compare.explain(compare, compare.answer)).toBe(`The second note was ${compare.answer}.`);
    const apart = (n: number) => ({ ...compare, prompt: [{ ...compare.prompt[0]!, midi: 60 }, { ...compare.prompt[1]!, midi: 60 + n }] });
    expect(COACH.compare.explain(apart(2), 'higher')).toBe('The second note was higher. A small step.');
    expect(COACH.compare.explain(apart(7), 'higher')).toBe('The second note was higher. A big jump.');
    expect(COACH['step-size'].explain(step, step.answer)).toMatch(/^\S+ to \S+ is a (half step: no key|whole step: one key) between them\.$/);
  });
});

describe('note-name answer', () => {
  it('marks the key and answers with its name by tap or 1–4', () => {
    const q = names('naturals');
    const { onAnswer } = ui(q);
    if (q.kind !== 'note-name') throw new Error('kind');
    expect(screen.getAllByRole('button', { name: 'Marked key' })).toHaveLength(1);
    // The keyboard is a picture here: keys disabled, and no key names its pitch.
    const keys = within(screen.getByRole('group', { name: 'Keyboard' })).getAllByRole('button');
    expect(keys.every((k) => (k as HTMLButtonElement).disabled)).toBe(true);
    expect(new Set(keys.map((k) => k.getAttribute('aria-label')))).toEqual(new Set(['White key', 'Black key', 'Marked key']));
    const choices = screen.getAllByRole('button').filter((b) => !b.closest('[role=group]'));
    expect(choices.map((b) => b.textContent)).toEqual(q.choices);
    fireEvent.pointerDown(choices[2]!, { button: 0 });
    fireEvent.keyDown(window, { key: '4' });
    expect(onAnswer.mock.calls.map((c) => c[0])).toEqual([q.choices[2], q.choices[3]]);
  });

  it('follows the notation setting: fixed-do names, black keys with both spellings', () => {
    setNotation('fixed-do');
    let q = names('naturals');
    for (let seed = 2; !(q.kind === 'note-name' && q.choices.includes('D')); seed++) q = names('naturals', seed);
    ui(q);
    expect(screen.getByRole('button', { name: 're' })).toBeInTheDocument();
    let a = names('accidentals');
    for (let seed = 2; !(a.kind === 'note-name' && a.choices.includes('F#/Gb')); seed++) a = names('accidentals', seed);
    ui(a);
    expect(within(document.body).getByRole('button', { name: 'fa♯ / sol♭' })).toBeInTheDocument();
    expect(COACH['note-name'].explain(a, 'F#/Gb')).toBe('That key is fa♯ / sol♭.');
  });
});
