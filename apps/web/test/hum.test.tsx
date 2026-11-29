// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const playNow = vi.hoisted(() => vi.fn());
vi.mock('../src/lib/audio', () => ({ audio: { playNow } }));

import { I18nProvider } from '@lingui/react';
import { generate, type HumQuestion } from '@tonic/engine';
import { ANSWER_UI, COACH, type AnswerProps } from '../src/exercises/registry';
import { i18n } from '../src/i18n';

const q = generate({ id: 'h', kind: 'hum', params: { degrees: ['5'], register: [48, 76], timbres: ['piano'] } }, 3) as HumQuestion;
const ui = (p: Partial<AnswerProps> = {}) => {
  const Answer = ANSWER_UI.hum;
  const fns = { onAnswer: vi.fn(), onReplay: vi.fn(), onReveal: vi.fn() };
  const props = { q, phase: 'answering' as const, onTonic: () => {}, selected: null, chosen: null, correct: null, lit: null, ...fns, ...p };
  const { rerender } = render(<I18nProvider i18n={i18n}><Answer {...props} /></I18nProvider>);
  return { ...fns, reveal: () => rerender(<I18nProvider i18n={i18n}><Answer {...props} revealed /></I18nProvider>) };
};

describe('hum answer', () => {
  it('before Reveal: Reveal and the keyboard alternative, never the grades; R reveals, Space replays', () => {
    const { onAnswer, onReveal, onReplay } = ui();
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Reveal', 'Use the keyboard instead']);
    fireEvent.keyDown(window, { key: '1' });
    expect(onAnswer).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: 'r' });
    fireEvent.click(screen.getByRole('button', { name: 'Reveal' }));
    fireEvent.keyDown(window, { key: ' ' });
    expect(onReveal).toHaveBeenCalledTimes(2);
    expect(onReplay).toHaveBeenCalledOnce();
  });

  it('the keyboard path marks home 1 and plays the tapped keys', () => {
    ui();
    fireEvent.click(screen.getByRole('button', { name: 'Use the keyboard instead' }));
    for (const home of screen.getAllByRole('button', { name: /, degree 1$/ })) expect(home).toHaveTextContent('1');
    expect(screen.queryByRole('button', { name: /, degree 5$/ })).toBeNull();
    playNow.mockClear();
    const keys = screen.getAllByRole('button').filter((b) => b.closest('[role="group"]'));
    fireEvent.pointerDown(keys[3]!, { button: 0 });
    fireEvent.pointerDown(keys[7]!, { button: 0 });
    expect(playNow.mock.calls.map((c) => c[0])).toEqual([51, 55]);
    expect(screen.getByRole('button', { name: 'Reveal' })).toBeInTheDocument();
  });

  it('after Reveal: the target lights and three grades answer by tap or 1-3', () => {
    const { onAnswer, reveal } = ui();
    reveal();
    expect(document.querySelector('[data-lit]')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Reveal' })).toBeNull();
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Nailed it' }), { button: 0 });
    fireEvent.keyDown(window, { key: '2' });
    fireEvent.keyDown(window, { key: '3' });
    expect(onAnswer.mock.calls.map((c) => c[0])).toEqual(['nailed', 'close', 'missed']);
  });

  it('coach lines name the degree', () => {
    expect(COACH.hum.ask(q, false)).toBe('Hum degree 5, then reveal');
    expect(COACH.hum.explain(q, '5')).toBe('Degree 5 sits a fifth above home: next time, hum up from 1.');
    expect(COACH.hum.explain(q, '5', 'nailed')).toBe('Nailed it: that was degree 5.');
  });
});
