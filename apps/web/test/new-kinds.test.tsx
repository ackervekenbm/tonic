// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/lib/audio', () => ({ audio: { playNow: () => {} } }));

import { I18nProvider } from '@lingui/react';
import { fifthsOrder, generate, minorFifthsOrder, modulationMaterial, progressionMaterial, type CompareParams, type ModulationQuestion, type ProgressionIdQuestion, type NoteNameParams, type Question } from '@tonic/engine';
import { keyLabel } from '../src/components/CircleOfFifths';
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

  it('step-size names a step on neighbouring letters (G to F♯, never G to G♭); a black key by its sharp going up, its flat going down', () => {
    const at = (a: number, b: number) => ({ ...step, prompt: [{ ...step.prompt[0]!, midi: a }, { ...step.prompt[1]!, midi: b }] });
    expect(COACH['step-size'].explain(at(61, 63), 'whole')).toBe('C♯ to D♯ is a whole step: one key between them.');
    expect(COACH['step-size'].explain(at(63, 61), 'whole')).toBe('E♭ to D♭ is a whole step: one key between them.');
    expect(COACH['step-size'].explain(at(64, 65), 'half')).toBe('E to F is a half step: no key between them.');
    expect(COACH['step-size'].explain(at(67, 66), 'half')).toBe('G to F♯ is a half step: no key between them.');
    expect(COACH['step-size'].explain(at(64, 63), 'half')).toBe('E to D♯ is a half step: no key between them.');
    expect(COACH['step-size'].explain(at(70, 72), 'whole')).toBe('B♭ to C is a whole step: one key between them.');
    setNotation('fixed-do');
    expect(COACH['step-size'].explain(at(66, 64), 'whole')).toBe('fa♯ to mi is a whole step: one key between them.');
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
    expect(screen.getAllByRole('button', { name: /^Marked key: / })).toHaveLength(1);
    // The keyboard is a picture here: keys disabled, and no key names its pitch.
    const keys = within(screen.getByRole('group', { name: 'Keyboard' })).getAllByRole('button');
    expect(keys.every((k) => (k as HTMLButtonElement).disabled)).toBe(true);
    expect(new Set(keys.map((k) => k.getAttribute('aria-label')!.replace(/:.*/, '')))).toEqual(new Set(['White key', 'Black key', 'Marked key']));
    // The marked key says where it sits, never its name.
    expect(screen.getByRole('button', { name: /^Marked key: / }).getAttribute('aria-label')).not.toMatch(/\b[A-G]\b/);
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

describe('chord-id answer', () => {
  const chords = (seed = 1) => generate({ id: 'ch', kind: 'chord-id', params: { chords: ['I', 'IV', 'V'], register: [48, 72], timbres: ['piano'] } }, seed);
  it('three big buttons, I, IV and V, by tap or 1–3', () => {
    const { onAnswer } = ui(chords());
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['I', 'IV', 'V']);
    fireEvent.pointerDown(screen.getByRole('button', { name: 'IV' }), { button: 0 });
    fireEvent.keyDown(window, { key: '3' });
    expect(onAnswer.mock.calls.map((c) => c[0])).toEqual(['IV', 'V']);
  });
  it('practice: a tap previews and the selected chord is pressed', () => {
    const onPreview = vi.fn();
    const { onAnswer } = ui(chords(), { onPreview, selected: 'V' });
    fireEvent.pointerDown(screen.getByRole('button', { name: 'I' }), { button: 0 });
    expect(onPreview).toHaveBeenCalledWith('I');
    expect(onAnswer).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'V' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'I' })).toHaveAttribute('aria-pressed', 'false');
  });
  it('feedback plays the chosen chord, then the right one when wrong; preview is the chord; explains the root', () => {
    const q = chords();
    if (q.kind !== 'chord-id') throw new Error('kind');
    const wrong = q.answer === 'I' ? 'V' : 'I';
    const at = (es: { time: number }[]) => [...new Set(es.map((e) => e.time))];
    expect(SOUND['chord-id']!.feedback(q, q.answer, true).map((e) => e.midi)).toEqual(q.prompt.map((e) => e.midi));
    const both = SOUND['chord-id']!.feedback(q, wrong, false);
    expect(both).toHaveLength(8);
    expect(at(both)).toEqual([0, 1.7]);
    expect(both.slice(4).map((e) => e.midi)).toEqual(q.prompt.map((e) => e.midi));
    expect(SOUND['chord-id']!.lit(q, both[3]!.midi, 3, wrong)).toBe(wrong);
    expect(SOUND['chord-id']!.lit(q, both[7]!.midi, 7, wrong)).toBe(q.answer);
    expect(SOUND['chord-id']!.preview!(q, 'IV')).toHaveLength(4);
    expect(COACH['chord-id'].explain(q, 'IV')).toBe('IV is built on 4: hear its root in the bass.');
    expect(COACH['chord-id'].first(q, true).answering).toBe(
      'Tap I (built on home), IV (built on 4), or V (built on 5) to hear it, then Check. Replay plays it all again; Play tonic plays home.',
    );
  });
});

describe('chord-id in a mode, every numeral', () => {
  const minor = (seed = 1) => generate({ id: 'chm', kind: 'chord-id', params: { chords: ['i', 'iv', 'V', 'bVI', 'bVII'], mode: 'minor', register: [48, 72], timbres: ['piano'] } }, seed);
  it('buttons show the numerals with real glyphs; feedback lights the chord by its fifth; every numeral has a line', () => {
    const q = minor();
    if (q.kind !== 'chord-id') throw new Error('kind');
    ui(q);
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['V', '♭VII', 'iv', '♭VI', 'i']);
    const wrong = q.answer === 'bVII' ? 'bVI' : 'bVII';
    const both = SOUND['chord-id']!.feedback(q, wrong, false);
    expect(SOUND['chord-id']!.lit(q, both[3]!.midi, 3, wrong)).toBe(wrong);
    expect(SOUND['chord-id']!.lit(q, both[7]!.midi, 7, wrong)).toBe(q.answer);
    expect(COACH['chord-id'].explain(q, 'bVII')).toBe('♭VII is built on ♭7, a whole step below home: a major chord.');
    expect(COACH['chord-id'].name!('bVI', q)).toBe('♭VI');
    expect(COACH['chord-id'].first(q, false).answering).toContain('♭VII (built on ♭7)');
    const all = generate({ id: 'cha', kind: 'chord-id', params: { chords: ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°', 'bVII', 'iv', 'bVI'], register: [48, 72], timbres: ['piano'] } }, 1);
    for (const r of ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°', 'bVII', 'iv', 'bVI', 'i']) expect(COACH['chord-id'].explain(all, r)).toMatch(/built on/);
    expect(COACH['chord-id'].explain(all, 'vii°')).toBe('vii° is built on 7: a diminished chord, tense, leaning home.');
  });
});

describe('chord-id lights by place, not pitch', () => {
  it('answer iv, chosen IV: the feedback lights IV for its four notes, then iv', () => {
    let seed = 0;
    let q = generate({ id: 'chiv', kind: 'chord-id', params: { chords: ['IV', 'iv'], register: [48, 72], timbres: ['piano'] } }, seed);
    while (q.answer !== 'iv') q = generate({ id: 'chiv', kind: 'chord-id', params: { chords: ['IV', 'iv'], register: [48, 72], timbres: ['piano'] } }, ++seed);
    const notes = SOUND['chord-id']!.feedback(q, 'IV', false);
    expect(notes).toHaveLength(8);
    expect(notes.map((e, i) => SOUND['chord-id']!.lit(q, e.midi, i, 'IV'))).toEqual(['IV', 'IV', 'IV', 'IV', 'iv', 'iv', 'iv', 'iv']);
  });
});

describe('triad-quality answer', () => {
  const triads = (seed = 1) => generate({ id: 'tq', kind: 'triad-quality', params: { qualities: ['major', 'minor', 'diminished', 'augmented'], register: [48, 72], timbres: ['piano'] } }, seed);
  it('four buttons, by tap, 1–4 or M/N/D/A', () => {
    const { onAnswer } = ui(triads());
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Major', 'Minor', 'Diminished', 'Augmented']);
    expect(screen.getByRole('button', { name: 'Diminished' })).toHaveAttribute('aria-keyshortcuts', 'D');
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Minor' }), { button: 0 });
    for (const key of ['m', 'N', 'd', 'a', '4']) fireEvent.keyDown(window, { key });
    expect(onAnswer.mock.calls.map((c) => c[0])).toEqual(['minor', 'major', 'minor', 'diminished', 'augmented', 'augmented']);
  });
  it('feedback plays the chosen quality, then the right one, on the same root; coach lines explain the sound', () => {
    const q = triads();
    if (q.kind !== 'triad-quality') throw new Error('kind');
    const wrong = q.answer === 'minor' ? 'major' : 'minor';
    expect(SOUND['triad-quality']!.feedback(q, q.answer, true)).toEqual(q.prompt);
    const both = SOUND['triad-quality']!.feedback(q, wrong, false);
    expect(both).toHaveLength(14);
    expect(both.slice(0, 7).map((e) => e.midi)[0]).toBe(q.root);
    expect(both.slice(7).map((e) => e.midi)).toEqual(q.prompt.map((e) => e.midi));
    expect(both[7]!.time).toBeGreaterThan(Math.max(...both.slice(0, 7).map((e) => e.time + e.duration)));
    expect(COACH['triad-quality'].explain(q, 'minor')).toBe('Minor: the middle note is a half step lower than major.');
    expect(COACH['triad-quality'].name!('augmented', q)).toBe('augmented');
    expect(COACH['triad-quality'].first(q, false).answering).toBe('Tap major, minor, diminished, or augmented. Replay plays it again.');
  });
});

describe('key-signature answer', () => {
  const sigs = (seed: number) => generate({ id: 'ks', kind: 'key-signature', params: { keys: 'all' } }, seed);
  const find = (answer: string) => {
    for (let seed = 0; ; seed++) if (sigs(seed).answer === answer) return sigs(seed);
  };
  it('shows the signature in words and four keys; answers by tap or 1–4', () => {
    const q = find('A');
    const { onAnswer } = ui(q);
    expect(screen.getByText('3 sharps')).toBeInTheDocument();
    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(4);
    expect(buttons.map((b) => b.textContent)).toContain('A major');
    fireEvent.keyDown(window, { key: '2' });
    expect(onAnswer).toHaveBeenCalledWith((q as { choices: string[] }).choices[1]);
    expect(COACH['key-signature'].explain(q, 'A')).toBe('3 sharps is A major.');
  });
  it('one flat, none, and fixed-do key names', () => {
    expect(COACH['key-signature'].explain(find('F'), 'F')).toBe('1 flat is F major.');
    expect(COACH['key-signature'].explain(find('C'), 'C')).toBe('No sharps or flats is C major.');
    setNotation('fixed-do');
    ui(find('Ab'));
    expect(screen.getByText('4 flats')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'la♭ major' })).toBeInTheDocument();
    expect(COACH['key-signature'].name!('F#', find('F#'))).toBe('fa♯ major');
  });
  it('minor: asks for the minor key, lists minor keys, and names the relative major (not the parallel one)', () => {
    const minor = (seed: number) => generate({ id: 'ksm', kind: 'key-signature', params: { keys: 'all', mode: 'minor' } }, seed);
    const findMinor = (answer: string) => {
      for (let seed = 0; ; seed++) if (minor(seed).answer === answer) return minor(seed);
    };
    const q = findMinor('C');
    ui(q);
    expect(screen.getByText('3 flats')).toBeInTheDocument();
    expect(screen.getAllByRole('button').every((b) => b.textContent!.endsWith(' minor'))).toBe(true);
    expect(screen.getByRole('button', { name: 'C minor' })).toBeInTheDocument();
    expect(COACH['key-signature'].ask(q, false)).toBe('Which minor key is it?');
    expect(COACH['key-signature'].first(q, false).answering).toBe('Tap the minor key that has these sharps or flats.');
    expect(COACH['key-signature'].explain(q, 'C')).toBe('3 flats: C minor, the relative minor of E♭ major.');
    expect(COACH['key-signature'].explain(findMinor('A'), 'A')).toBe('No sharps or flats: A minor, the relative minor of C major.');
    // Spelled from the signature: G♯ minor (5 sharps) of B major, E♭ minor (6 flats) of G♭ major.
    expect(COACH['key-signature'].explain(findMinor('G#'), 'G#')).toBe('5 sharps: G♯ minor, the relative minor of B major.');
    expect(COACH['key-signature'].explain(findMinor('Eb'), 'Eb')).toBe('6 flats: E♭ minor, the relative minor of G♭ major, the same keys as F♯ major on the circle.');
    // Every minor key's explanation names a major key the circle shows.
    const circle = fifthsOrder.map((k) => `${keyLabel(k)} major`);
    for (const m of minorFifthsOrder) expect(circle.some((k) => COACH['key-signature'].explain(findMinor(m), m).includes(k))).toBe(true);
    expect(COACH['key-signature'].name!('C#', findMinor('C#'))).toBe('C♯ minor');
    expect(COACH['key-signature'].explain(q, 'C')).not.toMatch(/parallel/);
  });
});

describe('degree-id explanations in minor', () => {
  const deg = (mode: 'major' | 'minor') => generate({ id: 'd', kind: 'degree-id', params: { mode, degrees: ['1', '2', '3', '4', '5', '6', '7'], timbres: ['piano'], register: [48, 72] } }, 1);
  it('♭7 steps a whole step up to home; 5 makes no leading-tone promise; major unchanged', () => {
    expect(COACH['degree-id'].explain(deg('minor'), '7')).toBe('♭7 steps up a whole step to home.');
    expect(COACH['degree-id'].explain(deg('minor'), '5')).toBe('5 climbs through ♭6 and ♭7 up to home.');
    expect(COACH['degree-id'].explain(deg('minor'), '3')).toBe('♭3 walks down through 2 to home.');
    expect(COACH['degree-id'].explain(deg('major'), '7')).toBe('7 leans straight up into home.');
    expect(COACH['degree-id'].explain(deg('major'), '5')).toBe('5 climbs through 6 and 7 up to home: hear how it pulls there.');
  });
});

describe('degree-id in the bass', () => {
  const bass = generate({ id: 'b', kind: 'degree-id', params: { mode: 'major', degrees: ['1', '5'], timbres: ['piano'], register: [48, 72], voice: 'bass' } }, 2);
  it('previews and resolves low; says the note is low', () => {
    expect(SOUND['degree-id']!.preview!(bass, bass.answer)).toBe(bass.prompt[0]!.midi);
    expect(SOUND['degree-id']!.feedback(bass, bass.answer, true)[0]!.midi).toBe(bass.prompt[0]!.midi);
    expect(COACH['degree-id'].first(bass, false).listening).toBe('These chords set the key. Then one low note plays, in the bass.');
  });
});

describe('mode-id answer', () => {
  const modes = (seed: number, ms: ('major' | 'minor' | 'mixolydian' | 'dorian')[] = ['major', 'minor'], material: 'cadence' | 'phrase' = 'cadence') =>
    generate({ id: 'm', kind: 'mode-id', params: { modes: ms, material, register: [48, 76], timbres: ['piano'] } }, seed);

  it('two big buttons, Major and Minor, answered by tap or the keys M and N', () => {
    const { onAnswer } = ui(modes(1));
    const buttons = screen.getAllByRole('button');
    expect(buttons.map((b) => b.textContent)).toEqual(['Major', 'Minor']);
    expect(buttons.map((b) => b.getAttribute('aria-keyshortcuts'))).toEqual(['M', 'N']);
    expect(buttons[0]!.className).toContain('h-24');
    fireEvent.keyDown(window, { key: 'n' });
    fireEvent.keyDown(window, { key: 'M' });
    fireEvent.pointerDown(buttons[1]!, { button: 0 });
    expect(onAnswer.mock.calls.map((c) => c[0])).toEqual(['minor', 'major', 'minor']);
  });

  it('the modes: Mixolydian on X, Dorian on D', () => {
    const { onAnswer } = ui(modes(1, ['dorian', 'major', 'mixolydian', 'minor']));
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Major', 'Minor', 'Mixolydian', 'Dorian']);
    fireEvent.keyDown(window, { key: 'x' });
    fireEvent.keyDown(window, { key: 'd' });
    expect(onAnswer.mock.calls.map((c) => c[0])).toEqual(['mixolydian', 'dorian']);
  });

  it('coach: asks major or minor and explains the third; names the answer', () => {
    const q = modes(1);
    expect(COACH['mode-id'].ask(q, false)).toBe('Was it major or minor?');
    expect(COACH['mode-id'].explain(q, 'minor', 'major')).toBe('Minor has a ♭3: hear how the third sits lower.');
    expect(COACH['mode-id'].explain(q, 'major', 'minor')).toBe('Major has a bright 3: hear how the third sits higher.');
    expect(COACH['mode-id'].explain(q, 'minor', 'minor')).toBe('Minor has a ♭3: hear how the third sits lower.');
    // The cue comes from the pair: the ♭7 tells major from Mixolydian, the bright 6 minor from Dorian, either way round.
    expect(COACH['mode-id'].explain(q, 'mixolydian', 'major')).toBe('Mixolydian is major with a ♭7.');
    expect(COACH['mode-id'].explain(q, 'major', 'mixolydian')).toBe('Mixolydian is major with a ♭7.');
    expect(COACH['mode-id'].explain(q, 'dorian', 'minor')).toBe('Dorian is minor with a bright 6.');
    expect(COACH['mode-id'].explain(q, 'minor', 'dorian')).toBe('Dorian is minor with a bright 6.');
    // Across the third (major vs Dorian, minor vs Mixolydian), the third by the right answer.
    expect(COACH['mode-id'].explain(q, 'major', 'dorian')).toBe('Major has a bright 3: hear how the third sits higher.');
    expect(COACH['mode-id'].explain(q, 'mixolydian', 'minor')).toBe('Mixolydian is major with a ♭7.');
    expect(COACH['mode-id'].name!('minor', q)).toBe('minor');
    expect(COACH['mode-id'].first(modes(1, ['major', 'minor'], 'phrase'), false).listening).toBe('A low note holds home while a short tune plays over it.');
  });

  it('feedback: the material in the chosen mode, then the right one when wrong; right, once', () => {
    const q = modes(2, ['major', 'minor'], 'phrase');
    const wrong = q.answer === 'major' ? 'minor' : 'major';
    const n = q.prompt.length;
    expect(SOUND['mode-id']!.feedback(q, q.answer, true)).toEqual(q.prompt);
    const both = SOUND['mode-id']!.feedback(q, wrong, false);
    expect(both).toHaveLength(2 * n);
    expect(both.slice(n).map((e) => e.midi)).toEqual(q.prompt.map((e) => e.midi));
    expect(both.slice(0, n).map((e) => e.midi)).not.toEqual(q.prompt.map((e) => e.midi));
    expect(both[n]!.time).toBeGreaterThan(Math.max(...both.slice(0, n).map((e) => e.time + e.duration)));
  });
});

describe('progression-id answer', () => {
  const loops = (seed = 1) => generate({ id: 'pl', kind: 'progression-id', params: { set: 'loops', choices: ['axis', 'axis-vi', 'doo-wop', 'fifties-ii', 'three-chord'], bpm: [80, 100], style: 'pop', timbres: ['piano'] } }, seed);
  const cadences = (seed = 1) => generate({ id: 'pc', kind: 'progression-id', params: { set: 'cadences', choices: ['authentic', 'plagal', 'half', 'deceptive'], bpm: [80, 100], style: 'ballad', timbres: ['piano'] } }, seed);
  it('one button per progression: numerals with en dashes and a name; 1–n answer; "Play" only with a practice preview', () => {
    const { onAnswer } = ui(loops());
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['I–V–vi–IVAxis', 'vi–IV–I–VAxis from vi', 'I–vi–IV–VDoo-wop', 'I–vi–ii–VFifties with ii', 'I–IV–V–IVThree-chord']);
    fireEvent.pointerDown(screen.getByRole('button', { name: /Doo-wop/ }), { button: 0 });
    fireEvent.keyDown(window, { key: '5' });
    expect(onAnswer.mock.calls.map((c) => c[0])).toEqual(['doo-wop', 'three-chord']);
    expect(screen.queryByText('Play')).toBeNull();
    // Bar 3 tells doo-wop from fifties-ii.
    expect(COACH['progression-id'].explain(loops(), 'doo-wop')).toBe('Doo-wop: vi goes to IV, a major chord, then V.');
  });
  it('accessible names: the name, then the chords with flats said "flat"; the Play hint is not read', () => {
    const borrowed = generate({ id: 'pb', kind: 'progression-id', params: { set: 'borrowed', choices: ['mixo-vamp', 'minor-iv', 'aeolian-climb'], bpm: [80, 100], style: 'pop', timbres: ['piano'] } }, 1);
    ui(borrowed, { onPreview: vi.fn() });
    expect(screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Mixolydian vamp: I, flat VII, IV, I', 'Minor iv: I, IV, iv, I', 'Aeolian climb: I, flat VI, flat VII, I']);
    for (const hint of screen.getAllByText('Play')) expect(hint).toHaveAttribute('aria-hidden', 'true');
  });
  it('practice: a tap previews (Play), not answers; the preview is that progression in the question\'s key', () => {
    const q = cadences();
    const onPreview = vi.fn();
    const { onAnswer } = ui(q, { onPreview });
    expect(screen.getAllByText('Play')).toHaveLength(4);
    fireEvent.pointerDown(screen.getByRole('button', { name: /Plagal/ }), { button: 0 });
    expect(onPreview).toHaveBeenCalledWith('plagal');
    expect(onAnswer).not.toHaveBeenCalled();
    expect(screen.getAllByRole('button').map((b) => b.textContent)[0]).toBe('I–IV–V–IAuthenticPlay');
    expect(SOUND['progression-id']!.preview!(q, 'plagal')).toEqual(progressionMaterial(q as ProgressionIdQuestion, 'plagal'));
  });
  it('feedback: chosen then right, same key and tempo, lit bar by bar by place; coach lines', () => {
    const q = cadences(3) as ProgressionIdQuestion;
    const wrong = q.answer === 'deceptive' ? 'authentic' : 'deceptive';
    expect(SOUND['progression-id']!.feedback(q, q.answer, true)).toEqual(q.prompt);
    const both = SOUND['progression-id']!.feedback(q, wrong, false);
    const n = progressionMaterial(q, wrong).length;
    const lits = both.map((e, i) => SOUND['progression-id']!.lit(q, e.midi, i, wrong));
    expect([...new Set(lits)]).toEqual([0, 1, 2, 3].map((b) => `${wrong}:${b}`).concat([0, 1, 2, 3].map((b) => `${q.answer}:${b}`)));
    expect(lits[n]).toBe(`${q.answer}:0`);
    ui(q, { phase: 'feedback', chosen: wrong, correct: false, lit: `${wrong}:2` });
    const lit = [...document.querySelectorAll('.bg-accent')];
    expect(lit.map((e) => e.textContent)).toEqual(['V']); // the third chord of the chosen one, bar 2
    expect(screen.getByRole('button', { name: new RegExp(wrong === 'deceptive' ? 'Deceptive' : 'Authentic') })).toContainElement(lit[0] as HTMLElement);
    expect(COACH['progression-id'].explain(q, 'deceptive')).toBe('Deceptive: V goes to vi instead of home.');
    expect(COACH['progression-id'].name!('deceptive', q)).toBe('Deceptive (I–IV–V–vi)');
    expect(COACH['progression-id'].ask(q, false)).toBe('Which ending was it?');
    expect(COACH['progression-id'].first(loops(), false).listening).toBe('A band plays a chord loop, twice. No cadence first: the chords set the key themselves.');
    for (const id of ['axis', 'axis-vi', 'doo-wop', 'fifties-ii', 'three-chord', 'authentic', 'plagal', 'half', 'deceptive', 'mixo-vamp', 'minor-iv', 'aeolian-climb'])
      expect(COACH['progression-id'].explain(q, id)).not.toBe('');
  });
});

describe('modulation answer', () => {
  const all = (seed = 1) => generate({ id: 'm', kind: 'modulation', params: { moves: ['up-half', 'up-whole', 'to-relative-minor', 'up-fourth'], bpm: [80, 100], style: 'pop', timbres: ['piano'] } }, seed) as ModulationQuestion;
  it('one button per move, keys 1–n; "Play" previews that move only in the practice round', () => {
    const { onAnswer } = ui(all());
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Up a half step', 'Up a whole step', 'To the relative minor', 'Up a fourth']);
    fireEvent.pointerDown(screen.getByRole('button', { name: 'To the relative minor' }), { button: 0 });
    fireEvent.keyDown(window, { key: '4' });
    expect(onAnswer.mock.calls.map((c) => c[0])).toEqual(['to-relative-minor', 'up-fourth']);
    expect(screen.queryByText('Play')).toBeNull();
  });
  it('practice: a tap previews the move from the question\'s key, not answers', () => {
    const q = all(2);
    const onPreview = vi.fn();
    const { onAnswer } = ui(q, { onPreview });
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Up a fourth' }), { button: 0 });
    expect(onPreview).toHaveBeenCalledWith('up-fourth');
    expect(onAnswer).not.toHaveBeenCalled();
    expect(SOUND.modulation!.preview!(q, 'up-fourth')).toEqual(modulationMaterial(q, 'up-fourth'));
  });
  it('feedback: the first home, then the new one; wrong, then the first home and the right new one; coach lines', () => {
    const q = all(3);
    const h = q.tonicMidi;
    const shift = { 'up-half': 1, 'up-whole': 2, 'to-relative-minor': -3, 'up-fourth': 5 }[q.answer];
    expect(SOUND.modulation!.feedback(q, q.answer, true).map((e) => e.midi)).toEqual([h, h + shift]);
    const wrong = q.answer === 'up-half' ? 'up-fourth' : 'up-half';
    const both = SOUND.modulation!.feedback(q, wrong, false);
    expect(both.map((e) => e.midi)).toEqual([h, h + (wrong === 'up-half' ? 1 : 5), h, h + shift]);
    expect(both.map((e, i) => SOUND.modulation!.lit(q, e.midi, i, wrong))).toEqual([wrong, wrong, q.answer, q.answer]);
    expect(COACH.modulation.first(q, false).listening).toBe('A band plays in one key, then moves to another.');
    expect(COACH.modulation.first(q, true).answering).toContain('Play tonic plays the first home');
    expect(COACH.modulation.ask(q, false)).toBe('How did home move?');
    expect(COACH.modulation.explain(q, 'to-relative-minor')).toBe('To the relative minor: the new home is three half steps lower and sounds sad, with the same notes.');
    expect(COACH.modulation.name!('up-whole', q)).toBe('up a whole step'); // mid-sentence: "it was up a whole step"
    for (const m of ['up-half', 'up-whole', 'up-fourth']) expect(COACH.modulation.explain(q, m)).toMatch(/half steps? higher|next key up/);
  });
});
