// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { i18n } from '@lingui/core';
import { plural, select, t } from '@lingui/core/macro';
import {
  compare, DEFAULT_ANCHOR_MIDI, degreeLabel, noteOctave, phraseOf, MODE_OFFSETS, extraAllowed, parseTapAnswer, TAP_PASS, type TapBeatQuestion, degreeToMidi, fromAnchor, PC_NAMES, type TonicNameQuestion, promptTonic, resolution, romanLabel, triad, triadNotes,
  modeMaterial, type Mode, type ModeIdQuestion, progressionMaterial, type ProgressionIdQuestion, modulationMaterial, modulationTarget, type ModulationMove, type ModulationQuestion,
  type ChordIdQuestion, type Degree, type DegreeIdQuestion, type DictationQuestion, type KeySignatureQuestion, type Kind, type NoteEvent, type NoteNameQuestion, type Question, type Quality, type Roman, type TriadQualityQuestion,
} from '@tonic/engine';
import type { JSX } from 'react';
import { keyLabel, relativeMajorLabel, signatureText } from '../components/CircleOfFifths';
import { pitchName } from '../components/Keyboard';
import { OCTAVE_MARK } from '../lib/degree';
import { getNotation } from '../lib/notation';
import type { Phase } from '../practice/usePracticeSession';
import { ChordAnswer } from './chord-id/ChordAnswer';
import { CompareAnswer } from './compare/CompareAnswer';
import { DegreeAnswer } from './degree-id/DegreeAnswer';
import { DictationAnswer } from './dictation/DictationAnswer';
import { HumAnswer } from './hum/HumAnswer';
import { ModeAnswer } from './mode-id/ModeAnswer';
import { KeySignatureAnswer } from './key-signature/KeySignatureAnswer';
import { displayNoteName, NoteNameAnswer } from './note-name/NoteNameAnswer';
import { StepSizeAnswer } from './step-size/StepSizeAnswer';
import { TapAnswer } from './tap-beat/TapAnswer';
import { TonicNameAnswer } from './tonic-name/TonicNameAnswer';
import { ModulationAnswer, moveName } from './modulation/ModulationAnswer';
import { numerals, ProgressionAnswer, progressionName } from './progression-id/ProgressionAnswer';
import { QualityAnswer } from './triad-quality/QualityAnswer';

/**
 * The web side of an exercise kind. To add a kind: register its generator and grader in the engine
 * (`KIND_REGISTRY`, `exercises/kinds.ts`), then give it an ANSWER_UI and a COACH entry here (SOUND is optional).
 */
export interface AnswerProps {
  q: Question;
  phase: Phase;
  /** Commits the answer. `sounding`: the UI already plays the answer's first feedback note. */
  onAnswer(a: string, sounding?: boolean): void;
  /** Warm-up only: hear a choice before committing it (then `selected` holds it). */
  onPreview?(a: string): void;
  onReplay(): void;
  onTonic(): void;
  selected: string | null;
  chosen: string | null;
  /** Whether `chosen` was right; null before answering. */
  correct: boolean | null;
  /** The answer currently sounding in the feedback, lit in sync with the audio. */
  lit: string | null;
  /** Self-graded kinds: play the target; then `revealed` and the grade buttons. */
  onReveal?(): void;
  revealed?: boolean;
  /** A warm-up question: nothing in it counts. */
  warmup?: boolean;
}

export interface Coach {
  /** The guided first question's lines, while listening and while answering. `preview`: a tap only previews, Check commits. */
  first(q: Question, preview: boolean): { listening: string; answering: string };
  /** The question asked while answering (`revealed`: a self-graded kind's target has played). */
  ask(q: Question, revealed: boolean): string;
  /** One line on the right answer, shown with the feedback (`chosen`: the learner's answer, e.g. a self-grade). */
  explain(q: Question, answer: string, chosen?: string | null): string;
  /** The answer as the feedback names it ("Not quite: it was …"); the answer string itself without this; '' for just "Not quite". */
  name?(answer: string, q: Question): string;
}

export interface Sound {
  /** Played after an answer, e.g. how the chosen note resolves home. */
  feedback(q: Question, answer: string, correct: boolean): NoteEvent[];
  /** The answer a feedback note lights; `index`: the note's place in `feedback` (for kinds whose answers repeat a note); `chosen`: the learner's answer. */
  lit(q: Question, midi: number, index: number, chosen: string): string;
  /** The note (or notes, e.g. a chord) a warm-up choice previews. Without it the warm-up commits on tap, as scored questions do. */
  preview?(q: Question, answer: string): number | NoteEvent[];
}

export const ANSWER_UI: Record<Kind, (props: AnswerProps) => JSX.Element> = {
  'degree-id': DegreeAnswer,
  compare: CompareAnswer,
  'step-size': StepSizeAnswer,
  'note-name': NoteNameAnswer,
  'chord-id': ChordAnswer,
  'key-signature': KeySignatureAnswer,
  hum: HumAnswer,
  dictation: DictationAnswer,
  'tonic-name': TonicNameAnswer,
  'tap-beat': TapAnswer,
  'mode-id': ModeAnswer,
  'triad-quality': QualityAnswer,
  'progression-id': ProgressionAnswer,
  modulation: ModulationAnswer,
};

const GAP = 0.5; // seconds between "yours" and the correct resolution
const ON_TIME_MS = 20; // a tap-beat median this close to the beat reads "right on time"; past it, a little early or late
const end = (es: NoteEvent[]) => Math.max(0, ...es.map((e) => e.time + e.duration));
// After answering, hear the two notes again.
const twoNotes: Sound = { feedback: (q) => q.prompt.map((e) => ({ ...e, time: e.time - q.prompt[0]!.time })), lit: (q) => q.answer };
const chord = (q: Question, r: Roman, time = 0): NoteEvent[] =>
  triad(q.key!, r, q.tonicMidi!).map((midi) => ({ midi, time, duration: 1.2, velocity: 0.8 }));
// Only 3, 6 and 7 can be flat in the modes taught (♭3, ♭6, ♭7); lines name them as the key shows them.
const flats = (q: Question) => ({ three: degreeLabel(q.key!, '3'), six: degreeLabel(q.key!, '6'), seven: degreeLabel(q.key!, '7') });
const span = (q: Question) => Math.abs(q.prompt[1]!.midi - q.prompt[0]!.midi);
// One spelling for a black key: the sharp going up, the flat going down.
const spelled = (midi: number, up: boolean) => {
  const [sharp, flat] = pitchName(midi, getNotation()).split(' / ');
  return (up ? sharp : flat) ?? sharp!;
};

// The degree a numeral stands on, in major terms (`ROMAN_ROOT`).
const BUILT_ON: Record<Roman, string> = { I: '1', i: '1', ii: '2', iii: '3', IV: '4', iv: '4', V: '5', vi: '6', 'vii°': '7', bVII: '♭7', bVI: '♭6' };
const qualityName = (x: Quality) => ({ major: t`major`, minor: t`minor`, diminished: t`diminished`, augmented: t`augmented` })[x];

// Modes as a sentence names them.
const modeName = (m: Mode) => ({ major: t`major`, minor: t`minor`, mixolydian: t`Mixolydian`, dorian: t`Dorian` })[m];
const modeOptions = (q: Question) => new Intl.ListFormat(i18n.locale, { type: 'disjunction' }).format((q as ModeIdQuestion).choices.map(modeName));

// Home of the first key, then the new home after `move`: single notes, 1.2 s apart.
const homes = (q: Question, move: ModulationMove, time = 0): NoteEvent[] =>
  [q.tonicMidi!, modulationTarget(q.key!, q.tonicMidi!, move).tonicMidi].map((midi, i) => ({ midi, time: time + i * 1.2, duration: 1, velocity: 0.8 }));

const isMinorSig = (q: Question) => (q as KeySignatureQuestion).params.mode === 'minor';
const anchorOf = (q: Question) => (q as TonicNameQuestion).params.anchorMidi ?? DEFAULT_ANCHOR_MIDI;
const pcName = (midi: number) => displayNoteName(PC_NAMES[midi % 12]!);

/** Optional: kinds without feedback sound just show the result. */
export const SOUND: Partial<Record<Kind, Sound>> = {
  'degree-id': {
    feedback(q, answer, correct) {
      const d = q as DegreeIdQuestion;
      const mine = resolution(d, answer as Degree);
      return correct ? mine : [...mine, ...resolution(d, d.answer).map((e) => ({ ...e, time: e.time + end(mine) + GAP }))];
    },
    lit: (q, midi) => String(MODE_OFFSETS[q.key!.mode].indexOf((((midi - q.tonicMidi!) % 12) + 12) % 12) + 1),
    preview: (q, answer) => degreeToMidi(q.key!, answer as Degree, promptTonic(q as DegreeIdQuestion)),
  },
  // The chosen chord; when wrong, then the right one.
  'chord-id': {
    feedback(q, answer, correct) {
      const mine = chord(q, answer as Roman);
      return correct ? mine : [...mine, ...chord(q, q.answer as Roman, end(mine) + GAP)];
    },
    // By place, as chords share notes (IV and iv, ♭VII and vii°): the chosen chord's four notes, then the right one's.
    lit: (q, _midi, index, chosen) => (index < 4 ? chosen : q.answer),
    preview: (q, answer) => chord(q, answer as Roman),
  },
  // The chosen quality on the same root; when wrong, then the right one.
  'triad-quality': {
    feedback(q, answer, correct) {
      const root = (q as TriadQualityQuestion).root;
      const mine = triadNotes(root, answer as Quality);
      return correct ? mine : [...mine, ...triadNotes(root, q.answer as Quality).map((e) => ({ ...e, time: e.time + end(mine) + GAP }))];
    },
    lit: (q) => q.answer,
    preview: (q, answer) => triadNotes((q as TriadQualityQuestion).root, answer as Quality),
  },
  compare: twoNotes,
  'step-size': twoNotes,
  // The marked key, heard once.
  'note-name': { feedback: (q) => [{ midi: (q as NoteNameQuestion).midi, time: 0, duration: 1, velocity: 0.8 }], lit: (q) => q.answer },
  // Home, then the anchor: home in the octave the explanation counts from (anchor + distance), so the steps can be heard.
  'tonic-name': {
    feedback: (q) => [
      { midi: anchorOf(q) + fromAnchor(q.tonicMidi!, anchorOf(q)), time: 0, duration: 1, velocity: 0.8 },
      { midi: anchorOf(q), time: 1.2, duration: 1.2, velocity: 0.8 },
    ],
    lit: (_q, midi) => PC_NAMES[midi % 12]!,
  },
  // The same material in the chosen mode; when wrong, then in the right one.
  'mode-id': {
    feedback(q, answer, correct) {
      const mine = modeMaterial(q as ModeIdQuestion, answer as Mode);
      return correct ? mine : [...mine, ...modeMaterial(q as ModeIdQuestion, q.answer as Mode).map((e) => ({ ...e, time: e.time + end(mine) + GAP }))];
    },
    lit: (q) => q.answer,
  },
  // The chosen progression once, then (when wrong) the right one, same key, tempo and band.
  'progression-id': {
    feedback(q, answer, correct) {
      const mine = progressionMaterial(q as ProgressionIdQuestion, answer);
      return correct ? mine : [...mine, ...progressionMaterial(q as ProgressionIdQuestion, q.answer).map((e) => ({ ...e, time: e.time + end(mine) + GAP }))];
    },
    // By place: "<id>:<bar>" for the bar an event sounds in, the chosen progression's then the right one's.
    lit: (q, _midi, index, chosen) => {
      const p = q as ProgressionIdQuestion;
      const mine = progressionMaterial(p, chosen);
      const [id, e] = index < mine.length ? [chosen, mine[index]!] : [q.answer, progressionMaterial(p, q.answer)[index - mine.length]!];
      return `${id}:${Math.floor((e.time * p.bpm) / 240 + 1e-9)}`;
    },
    preview: (q, answer) => progressionMaterial(q as ProgressionIdQuestion, answer),
  },
  // The first home, then the new one after the chosen move; when wrong, then the first home and the right move's new one.
  modulation: {
    feedback(q, answer, correct) {
      const mine = homes(q, answer as ModulationMove);
      return correct ? mine : [...mine, ...homes(q, q.answer as ModulationMove, end(mine) + GAP)];
    },
    lit: (q, _midi, index, chosen) => (index < 2 ? chosen : q.answer),
    preview: (q, answer) => modulationMaterial(q as ModulationQuestion, answer as ModulationMove),
  },
  // Yours, then the phrase; right, the phrase once.
  dictation: {
    feedback(q, answer, correct) {
      const phrase = phraseOf(q as DictationQuestion, q.answer);
      if (correct) return phrase;
      const mine = phraseOf(q as DictationQuestion, answer);
      return [...mine, ...phrase.map((e) => ({ ...e, time: e.time + end(mine) + GAP }))];
    },
    // By place, as degrees repeat: "yours:<i>" for your notes, "phrase:<i>" for the phrase after them. Right, the
    // phrase alone plays, and lights your (identical) slots.
    lit: (_q, _midi, index, chosen) => {
      const n = chosen.split('-').length; // yours may be shorter or longer than the phrase
      return index < n ? `yours:${index}` : `phrase:${index - n}`;
    },
  },
};

// Lines are looked up when called (global i18n), not at import.
export const COACH: Record<Kind, Coach> = {
  'degree-id': {
    first(q, preview) {
      const { three, six, seven } = flats(q);
      const names: Record<Degree, string> = {
        1: t`home (1)`,
        2: t`the second (2)`,
        3: t`the third (${three})`,
        4: t`the fourth (4)`,
        5: t`the fifth (5)`,
        6: t`the sixth (${six})`,
        7: t`the seventh (${seven})`,
      };
      const options = new Intl.ListFormat(i18n.locale, { type: 'disjunction' }).format((q as DegreeIdQuestion).choices.map((d) => names[d]));
      return {
        listening: (q as DegreeIdQuestion).params.voice === 'bass' ? t`These chords set the key. Then one low note plays, in the bass.` : t`These chords set the key. Then one note plays.`,
        answering: preview
          ? t`Tap ${options} to hear it, then Check. Replay plays it all again; Play tonic plays home.`
          : t`Tap ${options}. Replay plays it all again; Play tonic plays home.`,
      };
    },
    ask: () => t`Which degree was it?`,
    /** How the answer resolves home; mirrors `resolution()` in the engine (2-4 walk down, 5-7 climb up, 5 falls before 6 and 7 are taught). */
    explain: (q, answer) => {
      const { three, six, seven } = flats(q);
      const choices = (q as DegreeIdQuestion).choices;
      if (answer === '5' && !choices.includes('6') && !choices.includes('7')) return t`5 falls straight down to home: open, then settled.`;
      return {
        '1': t`1 is home: nothing left to resolve.`,
        '2': t`2 steps down to 1: hear it settle.`,
        '3': t`${three} walks down through 2 to home.`,
        '4': t`4 walks down through ${three} and 2 to home.`,
        // A ♭7 is a whole step below home: no leading-tone pull to promise.
        '5': seven === '7' ? t`5 climbs through ${six} and ${seven} up to home: hear how it pulls there.` : t`5 climbs through ${six} and ${seven} up to home.`,
        '6': t`${six} climbs through ${seven} up to home.`,
        '7': seven === '7' ? t`${seven} leans straight up into home.` : t`${seven} steps up a whole step to home.`,
      }[answer as Degree];
    },
    name: (answer, q) => degreeLabel(q.key!, answer as Degree),
  },
  compare: {
    first: () => ({
      listening: t`Two notes play, one after the other.`,
      answering: t`Compare the second note with the first and tap Higher or Lower. Replay plays both notes again.`,
    }),
    ask: () => t`Was the second note higher or lower?`,
    // How far, without "half steps": this kind comes before the lesson that names them.
    explain: (q, answer) => {
      const dir = answer === 'higher' ? t`The second note was higher.` : t`The second note was lower.`;
      const n = span(q);
      return n <= 2 ? `${dir} ${t`A small step.`}` : n >= 7 ? `${dir} ${t`A big jump.`}` : dir;
    },
    name: (answer) => (answer === 'higher' ? t`higher` : t`lower`),
  },
  'step-size': {
    first: () => ({
      listening: t`Two neighbouring notes play.`,
      answering: t`A half step is the very next key; a whole step skips one key. Replay plays both notes again.`,
    }),
    ask: () => t`Half step or whole step?`,
    explain: (q, answer) => {
      const [x, y] = q.prompt.map((e) => e.midi) as [number, number];
      const a = spelled(x, y > x), b = spelled(y, y > x);
      return answer === 'half' ? t`${a} to ${b} is a half step: no key between them.` : t`${a} to ${b} is a whole step: one key between them.`;
    },
    name: (answer) => (answer === 'half' ? t`a half step` : t`a whole step`),
  },
  'note-name': {
    first: () => ({
      listening: t`One key on the keyboard has a dot.`,
      answering: t`Tap the name of the key with the dot; then you hear it.`,
    }),
    ask: () => t`Which note has the dot?`,
    explain: (_q, answer) => t`That key is ${displayNoteName(answer)}.`,
    name: displayNoteName,
  },
  'chord-id': {
    first(q, preview) {
      const names = (q as ChordIdQuestion).choices.map((r) => {
        const label = romanLabel(r, q.key!.mode), on = BUILT_ON[r];
        return on === '1' ? t`${label} (built on home)` : t`${label} (built on ${on})`;
      });
      const options = new Intl.ListFormat(i18n.locale, { type: 'disjunction' }).format(names);
      return {
        listening: t`These chords set the key. Then one chord plays.`,
        answering: preview
          ? t`Tap ${options} to hear it, then Check. Replay plays it all again; Play tonic plays home.`
          : t`Tap ${options}. Replay plays it all again; Play tonic plays home.`,
      };
    },
    ask: () => t`Which chord was it?`,
    explain: (q, answer) => {
      const label = romanLabel(answer as Roman, q.key!.mode);
      return ({
        I: t`${label} is built on 1: hear home in the bass.`,
        i: t`${label} is built on 1: hear home in the bass.`,
        ii: t`${label} is built on 2: a minor chord a step above home.`,
        iii: t`${label} is built on 3: a minor chord that shares two notes with I.`,
        IV: t`${label} is built on 4: hear its root in the bass.`,
        iv: t`${label} is built on 4 with a ♭6 in it: the minor four.`,
        V: t`${label} is built on 5: hear its root in the bass.`,
        vi: t`${label} is built on 6: a minor chord, the relative minor's home.`,
        'vii°': t`${label} is built on 7: a diminished chord, tense, leaning home.`,
        bVII: t`${label} is built on ♭7, a whole step below home: a major chord.`,
        bVI: t`${label} is built on ♭6: a major chord a half step above 5.`,
      })[answer as Roman];
    },
    name: (answer, q) => romanLabel(answer as Roman, q.key!.mode),
  },
  'triad-quality': {
    first(q, preview) {
      const options = new Intl.ListFormat(i18n.locale, { type: 'disjunction' }).format((q as TriadQualityQuestion).choices.map(qualityName));
      return {
        listening: t`One chord plays, note by note, then all together.`,
        answering: preview
          ? t`Tap ${options} to hear it, then Check. Replay plays it again.`
          : t`Tap ${options}. Replay plays it again.`,
      };
    },
    ask: () => t`Which kind of chord was it?`,
    // How the answer's notes differ from major's: the third, then the fifth.
    explain: (_q, answer) =>
      ({
        major: t`Major: bright and settled, the middle note a big third above the root.`,
        minor: t`Minor: the middle note is a half step lower than major.`,
        diminished: t`Diminished: minor with the top note a half step lower too, tense.`,
        augmented: t`Augmented: major with the top note a half step higher, unsettled.`,
      })[answer as Quality],
    name: (answer) => qualityName(answer as Quality),
  },
  'key-signature': {
    first: (q) =>
      isMinorSig(q)
        ? {
            listening: t`A key signature: the sharps or flats a minor key shares with its relative major.`,
            answering: t`Tap the minor key that has these sharps or flats.`,
          }
        : {
            listening: t`A key signature: the sharps or flats a major key uses.`,
            answering: t`Tap the major key that has these sharps or flats.`,
          },
    ask: (q) => (isMinorSig(q) ? t`Which minor key is it?` : t`Which major key is it?`),
    // Minor: the major key it shares the signature with is its relative (same notes), never its parallel (same home).
    explain: (q, answer) => {
      const sig = signatureText(q as KeySignatureQuestion);
      if (!isMinorSig(q)) return t`${sig} is ${keyLabel(answer)} major.`;
      const key = keyLabel(answer, 'minor'), relative = relativeMajorLabel(answer);
      // E♭ minor's six flats are G♭ major, which the circle shows as F♯ major (six sharps, the same keys).
      return answer === 'Eb'
        ? t`${sig}: ${key} minor, the relative minor of ${relative} major, the same keys as ${keyLabel('F#')} major on the circle.`
        : t`${sig}: ${key} minor, the relative minor of ${relative} major.`;
    },
    name: (answer, q) => (isMinorSig(q) ? t`${keyLabel(answer, 'minor')} minor` : t`${keyLabel(answer)} major`),
  },
  hum: {
    first: (q) =>
      q.key
        ? {
            listening: t`These chords set the key. Then nothing plays: it's your turn.`,
            answering: t`Hum the degree, out loud or quietly, then tap Reveal to hear it. Not able to hum? Use the keyboard instead and tap where you think it is. No microphone listens: grade yourself honestly, Nailed it, Close or Missed.`,
          }
        : {
            listening: t`Nothing plays: hum your anchor note from memory.`,
            answering: t`Hum your anchor, out loud or quietly, then tap Reveal to hear it. Not able to hum? Use the keyboard instead and tap the key you remember. No microphone listens: grade yourself honestly, Nailed it, Close or Missed.`,
          },
    ask: (q, revealed) => {
      const d = q.answer;
      if (!q.key) {
        const name = displayNoteName(d);
        return revealed ? t`How close were you to your anchor?` : t`Hum your anchor note (${name})`;
      }
      const label = degreeLabel(q.key, d as Degree);
      return revealed ? t`How close were you to degree ${label}?` : t`Hum degree ${label}, then reveal`;
    },
    explain: (q, answer, chosen) => {
      if (!q.key) {
        const name = displayNoteName(answer);
        return chosen === 'nailed' ? t`Nailed it: that was your anchor, ${name}.` : t`Your anchor is ${name}: hear it again in Profile and hum along. A few times a day and it sticks.`;
      }
      const { three, six, seven } = flats(q);
      const label = degreeLabel(q.key, answer as Degree);
      return chosen === 'nailed' ? t`Nailed it: that was degree ${label}.` : ({
        '1': t`Degree 1 is home itself: next time, hum the note the chords came to rest on.`,
        '2': t`Degree 2 sits one step above home: next time, hum up from 1.`,
        '3': t`Degree ${three} sits a third above home: next time, hum up from 1.`,
        '4': t`Degree 4 sits a fourth above home: next time, hum up from 1.`,
        '5': t`Degree 5 sits a fifth above home: next time, hum up from 1.`,
        '6': t`Degree ${six} sits a step above 5: next time, hum up from 1 through 5.`,
        // ♭7 is a whole step below home.
        '7': seven === '7' ? t`Degree 7 sits a half step below the next home up: next time, hum down from the high 1.` : t`Degree ${seven} sits a whole step below the next home up: next time, hum down from the high 1.`,
      })[answer as Degree];
    },
  },
  dictation: {
    first: () => ({
      listening: t`These chords set the key. Then a short phrase plays, note by note.`,
      answering: t`Write the phrase in the slots, one degree per note. Tap a degree to hear it in the key and fill the next slot; tap a filled slot to change it, Backspace deletes the last. When every slot is full, tap Check. Replay plays it all again; Play tonic plays home.`,
    }),
    ask: (q) => {
      const n = (q as DictationQuestion).notes.length;
      return t`Write the phrase: ${n} notes`;
    },
    explain(q, answer, chosen) {
      const n = (q as DictationQuestion).notes.length;
      const right = compare(q as DictationQuestion, chosen ?? answer).filter(Boolean).length;
      return right === n
        ? t`All ${n} notes right: you heard every step from home.`
        : `${plural(n, { one: `${right} of # note right.`, other: `${right} of # notes right.` })} ${t`Play yours, then the phrase, to hear where they part.`}`;
    },
    // A dot under a low note and over a high one (`Spoken` says "low 5", "high 1").
    name: (answer, q) => answer.split('-').map((d, i) => degreeLabel(q.key!, d as Degree) + OCTAVE_MARK[noteOctave(q as DictationQuestion, i)]).join(' '),
  },
  'tonic-name': {
    first: () => ({
      listening: t`These chords set a key. Then home plays once.`,
      answering: t`Hum your anchor and compare it with home: how many half steps apart are they? Tap home's letter on the keyboard; the keys stay silent until you answer. Replay plays it all again; Play tonic plays home.`,
    }),
    ask: () => t`Which letter is home?`,
    // From the anchor's pitch class: up to six half steps above, else below (as the feedback plays it).
    explain(q, answer) {
      const home = displayNoteName(answer);
      const anchor = pcName(anchorOf(q));
      const d = fromAnchor(PC_NAMES.indexOf(answer as (typeof PC_NAMES)[number]), anchorOf(q));
      const dir = d > 0 ? 'above' : d < 0 ? 'below' : 'same';
      const n = Math.abs(d);
      return t`Home was ${home}: ${select(dir, {
        above: plural(n, { 1: 'one half step above', 2: 'two half steps above', 3: 'three half steps above', 4: 'four half steps above', 5: 'five half steps above', 6: 'six half steps above', other: '# half steps above' }),
        below: plural(n, { 1: 'one half step below', 2: 'two half steps below', 3: 'three half steps below', 4: 'four half steps below', 5: 'five half steps below', other: '# half steps below' }),
        other: 'your anchor itself',
      })}${select(dir, { same: '', other: ` ${anchor}` })}.`;
    },
    name: displayNoteName,
  },
  'tap-beat': {
    first: (q) => {
      const target = (q as TapBeatQuestion).params.target;
      const what = select(target, {
        beat: 'Tap the big area, or press Space, on every beat until it stops: stay with the clicks.',
        downbeat: 'Tap the big area, or press Space, only on beat 1 of each bar, once every four beats.',
        other: 'Tap the big area, or press Space, once for each phrase, just as its last note starts.',
      });
      return {
        listening: t`A groove plays after four clicks that count you in.`,
        answering: t`Tap Start: four clicks count you in (1, 2, 3, 4), then the groove plays. ${what} Replay starts over.`,
      };
    },
    ask: (q) =>
      ({ beat: t`Tap every beat`, downbeat: t`Tap beat 1 of each bar`, 'phrase-end': t`Tap where each phrase ends` })[(q as TapBeatQuestion).params.target],
    // `chosen` is the take ("14/16 x1 -35ms"); the late or early line uses its median, and a pass says which way it leans.
    explain(q, _answer, chosen) {
      const a = parseTapAnswer(chosen ?? '');
      if (!a || a.hits + a.extra === 0) return t`No taps heard — tap the big area, or press Space`;
      if (!a.hits) return t`None of your taps landed near the beat — try recalibrating in Profile → Settings → Audio`;
      if (a.medianMs !== null && Math.abs(a.medianMs) > TAP_PASS.medianMs) {
        const ms = Math.abs(a.medianMs);
        return a.medianMs > 0 ? t`Your taps were about ${ms} ms late — try leaning in` : t`Your taps were about ${ms} ms early — try holding back`;
      }
      const { hits, targets: n, extra } = a;
      const count = select((q as TapBeatQuestion).params.target, {
        beat: plural(n, { one: `${hits} of # beat`, other: `${hits} of # beats` }),
        downbeat: plural(n, { one: `${hits} of # first beat`, other: `${hits} of # first beats` }),
        other: plural(n, { one: `${hits} of # phrase ending`, other: `${hits} of # phrase endings` }),
      });
      // Too many extra taps is the thing to fix then; otherwise which way the taps that landed lean.
      if (extra > extraAllowed(n)) return `${count}, ${plural(extra, { one: '# extra tap', other: '# extra taps' })}`;
      const m = a.medianMs;
      const lean = m === null ? '' : Math.abs(m) <= ON_TIME_MS ? t`right on time` : m < 0 ? t`mostly a little early` : t`mostly a little late`;
      return lean ? `${count}, ${lean}` : count;
    },
    name: () => '',
  },
  'mode-id': {
    first(q) {
      const options = modeOptions(q);
      return {
        listening: (q as ModeIdQuestion).phrase
          ? t`A low note holds home while a short tune plays over it.`
          : (q as ModeIdQuestion).params.material === 'arrangement'
            ? t`A band plays a short loop: drums, bass, chords and a tune.`
            : t`These chords set a key, then its home chord rings on.`,
        answering: t`Tap ${options}. Replay plays it all again; Play tonic plays home.`,
      };
    },
    ask: (q) => {
      const options = modeOptions(q);
      return t`Was it ${options}?`;
    },
    // The one note that tells the pair apart: ♭7 for major vs Mixolydian, 6 for minor vs Dorian, else the third by the
    // right answer; ♭ is read "flat" (Spoken).
    explain: (_q, answer, chosen) => {
      const pair = [answer, chosen];
      const cue = pair.includes('major') && pair.includes('mixolydian') ? 'mixolydian' : pair.includes('minor') && pair.includes('dorian') ? 'dorian' : answer;
      return ({
        major: t`Major has a bright 3: hear how the third sits higher.`,
        minor: t`Minor has a ♭3: hear how the third sits lower.`,
        mixolydian: t`Mixolydian is major with a ♭7.`,
        dorian: t`Dorian is minor with a bright 6.`,
      })[cue as Mode];
    },
    name: (answer) => modeName(answer as Mode),
  },
  'progression-id': {
    first(q, preview) {
      const set = (q as ProgressionIdQuestion).params.set;
      return {
        listening: {
          loops: t`A band plays a chord loop, twice. No cadence first: the chords set the key themselves.`,
          cadences: t`A band plays I and IV, then an ending. No cadence first: the chords set the key themselves.`,
          borrowed: t`A band plays four chords, one borrowed from minor. No cadence first: the chords set the key themselves.`,
        }[set],
        answering: preview
          ? t`Tap a choice to hear it, then Check. Replay plays it all again; Play tonic plays home.`
          : t`Tap your answer. Replay plays it all again; Play tonic plays home.`,
      };
    },
    ask: (q) => ({ loops: t`Which loop was it?`, cadences: t`Which ending was it?`, borrowed: t`Which progression was it?` })[(q as ProgressionIdQuestion).params.set],
    // What sets the right one apart: the ending for cadences, the first chord or the chord after V for loops.
    explain: (_q, answer) =>
      ({
        axis: t`Axis: home first, and V goes to vi.`,
        'axis-vi': t`Axis from vi: it starts on vi, the minor chord, not on home.`,
        'doo-wop': t`Doo-wop: vi goes to IV, a major chord, then V.`,
        'fifties-ii': t`Fifties with ii: vi goes to ii, a minor chord, then V.`,
        'three-chord': t`Three-chord: only I, IV and V; V goes back to IV.`,
        authentic: t`Authentic: V goes home to I, the strongest ending.`,
        plagal: t`Plagal: IV goes straight home to I, the soft "amen" ending.`,
        half: t`Half: it stops on V, still waiting to go home.`,
        deceptive: t`Deceptive: V goes to vi instead of home.`,
        'mixo-vamp': t`Mixolydian vamp: ♭VII, a whole step below home, comes right after I.`,
        'minor-iv': t`Minor iv: IV turns minor before home, a darker pull.`,
        'aeolian-climb': t`Aeolian climb: ♭VI then ♭VII climb back up to home.`,
      })[answer] ?? '',
    name: (answer, q) => `${progressionName(answer)} (${numerals((q as ProgressionIdQuestion).params.set, answer)})`,
  },
  modulation: {
    first: (_q, preview) => ({
      listening: t`A band plays in one key, then moves to another.`,
      answering: preview
        ? t`Hum the first home, then find the new one. Tap a choice to hear it, then Check. Replay plays it all again; Play tonic plays the first home.`
        : t`Hum the first home, then find the new one. Tap your answer. Replay plays it all again; Play tonic plays the first home.`,
    }),
    ask: () => t`How did home move?`,
    // The cue that tells the right move apart: how far home went, and which way.
    explain: (_q, answer) =>
      ({
        'up-half': t`Up a half step: the new home is the very next key up, a sudden lift.`,
        'up-whole': t`Up a whole step: the new home is two half steps higher, a bigger lift.`,
        'to-relative-minor': t`To the relative minor: the new home is three half steps lower and sounds sad, with the same notes.`,
        'up-fourth': t`Up a fourth: the new home is five half steps higher, on the old 4; only one note changes, so it sounds smooth.`,
      })[answer as ModulationMove],
    // Mid-sentence ("it was up a fourth"), so lower case.
    name: (answer) => moveName(answer as ModulationMove).replace(/^./, (c) => c.toLocaleLowerCase()),
  },
};
