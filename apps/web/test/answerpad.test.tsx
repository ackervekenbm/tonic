// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

const calls = vi.hoisted(() => [] as string[]);
vi.mock('../src/lib/audio', () => ({
  audio: { playNow: (midi: number) => calls.push(`playNow:${midi}`) },
}));

import { I18nProvider } from '@lingui/react';
import type { Degree } from '@tonic/engine';
import { AnswerPad } from '../src/components/AnswerPad';
import { i18n } from '../src/i18n';

const sound = { key: { tonic: 0, mode: 'major' }, tonicMidi: 60, timbre: 'piano' } as const;

function renderPad(choices: Degree[] = ['1', '3', '5']) {
  const onAnswer = vi.fn((d: Degree) => calls.push(`answer:${d}`));
  const onReplay = vi.fn();
  const onTonic = vi.fn();
  calls.length = 0;
  render(
    <I18nProvider i18n={i18n}>
      <AnswerPad choices={choices} onAnswer={onAnswer} onReplay={onReplay} onTonic={onTonic} disabled={false} sound={sound} />
    </I18nProvider>,
  );
  return { onAnswer, onReplay, onTonic };
}

describe('AnswerPad', () => {
  it('key 5 answers 5 when it is a choice', () => {
    const { onAnswer } = renderPad();
    fireEvent.keyDown(window, { key: '5' });
    expect(onAnswer).toHaveBeenCalledWith('5');
  });

  it('key 7 is ignored when not a choice', () => {
    const { onAnswer } = renderPad();
    fireEvent.keyDown(window, { key: '7' });
    expect(onAnswer).not.toHaveBeenCalled();
  });

  it('space replays and T plays the tonic', () => {
    const { onReplay, onTonic } = renderPad();
    fireEvent.keyDown(window, { key: ' ' });
    fireEvent.keyDown(window, { key: 't' });
    expect(onReplay).toHaveBeenCalledTimes(1);
    expect(onTonic).toHaveBeenCalledTimes(1);
  });

  it('pointerdown plays the note before answering', () => {
    renderPad();
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Degree 5' }), { button: 0 });
    expect(calls).toEqual(['playNow:67', 'answer:5']);
  });

  it('buttons are named by degree', () => {
    renderPad(['1', '5']);
    expect(screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Degree 1', 'Degree 5']);
  });

  it('with onCheck a tap only selects (no strike of its own) and Enter checks, but not over another control', () => {
    const onSelect = vi.fn();
    const onCheck = vi.fn();
    calls.length = 0;
    render(
      <I18nProvider i18n={i18n}>
        <button type="button">Replay</button>
        <AnswerPad choices={['1', '5']} onAnswer={onSelect} onReplay={vi.fn()} onTonic={vi.fn()} disabled={false} sound={sound} selected="5" onCheck={onCheck} />
      </I18nProvider>,
    );
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Degree 1' }), { button: 0 });
    expect(onSelect).toHaveBeenCalledWith('1');
    expect(calls).toEqual([]);
    expect(screen.getByRole('button', { name: 'Degree 5' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.keyDown(screen.getByRole('button', { name: 'Degree 1' }), { key: 'Enter' });
    expect(onCheck).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(screen.getByRole('button', { name: 'Replay' }), { key: 'Enter' });
    expect(onCheck).toHaveBeenCalledTimes(1);
  });

  it('in minor shows ♭3, ♭6 and ♭7 in their degree colours, said "flat 3"; the flat 3 plays E♭ (Review Focus 2)', () => {
    calls.length = 0;
    const minor = { ...sound, key: { tonic: 0, mode: 'minor' } } as const;
    render(
      <I18nProvider i18n={i18n}>
        <AnswerPad choices={['1', '2', '3', '4', '5', '6', '7']} onAnswer={vi.fn()} onReplay={vi.fn()} onTonic={vi.fn()} disabled={false} sound={minor} />
      </I18nProvider>,
    );
    const pad = screen.getAllByRole('button');
    expect(pad.map((b) => b.textContent)).toEqual(['1', '2', '♭3', '4', '5', '♭6', '♭7']);
    expect(pad.map((b) => b.getAttribute('aria-label'))).toEqual(['Degree 1', 'Degree 2', 'Degree flat 3', 'Degree 4', 'Degree 5', 'Degree flat 6', 'Degree flat 7']);
    expect(screen.getByRole('button', { name: 'Degree flat 3' }).style.backgroundColor).toBe('var(--degree-3)');
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Degree flat 3' }), { button: 0 });
    expect(calls[0]).toBe('playNow:63');
  });

  it('feedback: the right degree gets the success outline, a wrong pick is dimmed, and Correct is said once', () => {
    const pad = (chosen: Degree) =>
      render(
        <I18nProvider i18n={i18n}>
          <AnswerPad choices={['1', '3', '5']} onAnswer={vi.fn()} onReplay={vi.fn()} onTonic={vi.fn()} disabled sound={sound} correct="5" chosen={chosen} />
        </I18nProvider>,
      );
    const { unmount } = pad('1');
    const five = screen.getByRole('button', { name: 'Degree 5' }), one = screen.getByRole('button', { name: 'Degree 1' });
    expect(five).toHaveAttribute('data-result', 'right');
    expect(five.className).toContain('ring-accent');
    expect(five).toHaveTextContent('Correct');
    expect(one).toHaveAttribute('data-result', 'wrong');
    expect(one.className).toContain('opacity-50');
    expect(one.className).not.toContain('ring-4');
    expect(one).toHaveTextContent('Your answer');
    expect(screen.getByRole('button', { name: 'Degree 3' })).not.toHaveAttribute('data-result');
    unmount();
    // Picked right: the status says Correct, so the button only shows the check mark.
    pad('5');
    expect(screen.getByRole('button', { name: 'Degree 5' })).toHaveAttribute('data-result', 'right');
    expect(screen.getByRole('button', { name: 'Degree 5' })).not.toHaveTextContent('Correct');
    expect(document.querySelector('[data-result="wrong"]')).toBeNull();
  });

  it('in major nothing changes: plain numbers, no flats (Review Focus 1)', () => {
    renderPad(['1', '2', '3', '4', '5', '6', '7']);
    const pad = screen.getAllByRole('button');
    expect(pad.map((b) => b.textContent)).toEqual(['1', '2', '3', '4', '5', '6', '7']);
    expect(pad.map((b) => b.getAttribute('aria-label'))).toEqual(['Degree 1', 'Degree 2', 'Degree 3', 'Degree 4', 'Degree 5', 'Degree 6', 'Degree 7']);
    expect(document.body.textContent).not.toMatch(/♭|flat/);
  });
});
