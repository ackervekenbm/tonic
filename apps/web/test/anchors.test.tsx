// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const playNow = vi.hoisted(() => vi.fn());
const snd = vi.hoisted(() => ({ state: 'ready', unlock: vi.fn(async () => {}) }));
vi.mock('../src/lib/audio', () => ({ audio: { playNow, unlock: snd.unlock }, useAudioState: () => snd.state }));

import { I18nProvider } from '@lingui/react';
import { generate, type Question } from '@tonic/engine';
import { AnchorPicker } from '../src/components/AnchorPicker';
import { ANSWER_UI, COACH, SOUND, type AnswerProps } from '../src/exercises/registry';
import { i18n } from '../src/i18n';
import { getAnchor, setAnchor } from '../src/lib/anchor';

const tonicName = (seed: number, anchorMidi = 60) =>
  generate({ id: 't', kind: 'tonic-name', params: { register: [48, 76], timbres: ['piano'], anchorMidi } }, seed);
const ui = (q: Question, p: Partial<AnswerProps> = {}) => {
  const Answer = ANSWER_UI['tonic-name'];
  const onAnswer = vi.fn();
  render(
    <I18nProvider i18n={i18n}>
      <Answer q={q} phase="answering" onAnswer={onAnswer} onReplay={() => {}} onTonic={() => {}} selected={null} chosen={null} correct={null} lit={null} {...p} />
    </I18nProvider>,
  );
  return onAnswer;
};

beforeEach(() => {
  localStorage.clear();
  playNow.mockClear();
});

describe('anchor store', () => {
  it('defaults to A4, the tuning note, and round-trips per user', () => {
    expect(getAnchor('u1')).toEqual({ midi: 69, label: 'A, the tuning note' });
    setAnchor('u1', { midi: 64, label: 'x'.repeat(50) });
    expect(getAnchor('u1')).toEqual({ midi: 64, label: 'x'.repeat(40) });
    expect(getAnchor('u2').midi).toBe(69);
    localStorage.setItem('tonic.anchor.u3', '{"midi":"no"}');
    expect(getAnchor('u3').midi).toBe(69);
    setAnchor('', { midi: 40, label: 'E' });
    expect(localStorage.getItem('tonic.anchor.')).toBeNull();
    expect(getAnchor('').midi).toBe(69);
  });
});

describe('tonic-name', () => {
  it('one octave of named keys; a press answers without a sound', () => {
    const q = tonicName(1);
    const onAnswer = ui(q);
    const keys = screen.getAllByRole('button');
    expect(keys).toHaveLength(12);
    fireEvent.pointerDown(keys[2]!, { button: 0 });
    expect(onAnswer).toHaveBeenCalledWith('D');
    expect(playNow).not.toHaveBeenCalled();
  });

  it('in the feedback the keys are off, so Enter on the clicked one continues (the player checks aria-disabled)', () => {
    const q = tonicName(1);
    const onAnswer = ui(q, { phase: 'feedback', chosen: 'D', correct: true });
    const keys = screen.getAllByRole('button');
    for (const k of keys) expect(k).toHaveAttribute('aria-disabled', 'true');
    fireEvent.pointerDown(keys[4]!, { button: 0 });
    expect(onAnswer).not.toHaveBeenCalled();
  });

  it('explains home from the anchor: up to six half steps above, else below', () => {
    expect(COACH['tonic-name'].explain(tonicName(1, 60), 'D')).toBe('Home was D: two half steps above C.');
    expect(COACH['tonic-name'].explain(tonicName(1, 69), 'F')).toBe('Home was F: four half steps below A.');
    expect(COACH['tonic-name'].explain(tonicName(1, 40), 'E')).toBe('Home was E: your anchor itself.');
  });

  it('the feedback plays home at the distance the explanation names, then the anchor at its own pitch', () => {
    const withHome = (home: string, anchorMidi: number) => {
      let seed = 0;
      while (tonicName(seed, anchorMidi).answer !== home) seed++;
      const q = tonicName(seed, anchorMidi);
      return SOUND['tonic-name']!.feedback(q, q.answer, true).map((e) => e.midi);
    };
    expect(withHome('B', 69)).toEqual([71, 69]);
    expect(withHome('C', 40)).toEqual([36, 40]);
  });
});

describe('anchor hum coach', () => {
  it('asks for the anchor by name', () => {
    const q = generate({ id: 'h', kind: 'hum', params: { anchor: true, anchorMidi: 69 } }, 1);
    expect(COACH.hum.ask(q, false)).toBe('Hum your anchor note (A)');
    expect(COACH.hum.explain(q, q.answer, 'nailed')).toBe('Nailed it: that was your anchor, A.');
  });
});

describe('anchor picker', () => {
  it('saves a preset, or your own note picked on the keyboard with a label', () => {
    render(<I18nProvider i18n={i18n}><AnchorPicker userId="u1" /></I18nProvider>);
    expect(screen.getByRole('radio', { name: 'A, the tuning note' })).toBeChecked();
    fireEvent.click(screen.getByRole('radio', { name: 'E, the low E string' }));
    expect(getAnchor('u1')).toEqual({ midi: 40, label: 'E, the low E string' });
    fireEvent.click(screen.getByRole('radio', { name: "My own song's first note" }));
    fireEvent.pointerDown(screen.getByRole('button', { name: 'G4' }), { button: 0 });
    fireEvent.change(screen.getByRole('textbox', { name: 'Song' }), { target: { value: 'Happy birthday' } });
    expect(getAnchor('u1')).toEqual({ midi: 67, label: 'Happy birthday' });
  });

  it('has no sound pill: a tap unlocks audio, and Play waits for it', async () => {
    snd.state = 'locked';
    render(<I18nProvider i18n={i18n}><AnchorPicker userId="u2" /></I18nProvider>);
    expect(screen.queryByRole('button', { name: 'Tap to enable sound' })).toBeNull();
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Play your anchor' })));
    expect(snd.unlock).toHaveBeenCalled();
    expect(playNow).toHaveBeenCalledWith(69, 'piano');
    snd.state = 'ready';
  });
});
