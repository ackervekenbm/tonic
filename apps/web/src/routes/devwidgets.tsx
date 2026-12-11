// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { createLazyRoute } from '@tanstack/react-router';
import { generate, type Degree, type DictationQuestion } from '@tonic/engine';
import type { AttemptRecord } from '@tonic/shared';
import type { ReactNode } from 'react';
import { AnswerPad } from '../components/AnswerPad';
import { AudioCheck } from '../components/AudioCheck';
import { CircleOfFifths } from '../components/CircleOfFifths';
import { DiatonicChords } from '../components/DiatonicChords';
import { DegreeBadge } from '../components/DegreeBadge';
import { Keyboard } from '../components/Keyboard';
import { MasteryChecklist } from '../components/MasteryChecklist';
import { MasteryRing } from '../components/MasteryRing';
import { PracticeCalendar } from '../components/PracticeCalendar';
import { SoundGate } from '../components/SoundGate';
import { Waveform } from '../components/Waveform';
import { ANSWER_UI } from '../exercises/registry';
import { setTheme } from '../lib/theme';

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="mt-8">
    <h2 className="mb-3 text-sm font-medium tracking-wide text-muted uppercase">{title}</h2>
    <div className="flex flex-wrap items-start gap-4 rounded-2xl bg-surface p-5 ring-1 ring-line">{children}</div>
  </section>
);

const sound = { key: { tonic: 0, mode: 'major' }, tonicMidi: 60, timbre: 'piano' } as const;
const choices: Degree[] = ['1', '2', '3', '4', '5', '6', '7'];
const noop = () => {};
const pad = (label: string, extra: Partial<Parameters<typeof AnswerPad>[0]> = {}) => (
  <div key={label} className="w-full">
    <p className="mb-2 text-sm text-muted">{label}</p>
    <AnswerPad choices={choices} onAnswer={noop} onReplay={noop} onTonic={noop} disabled={false} sound={sound} {...extra} />
  </div>
);

// The other kinds' answers, each in its feedback state with a wrong pick.
const kinds = [
  { id: 'compare', kind: 'compare', params: { intervals: [2, 5], register: [48, 72], timbres: ['piano'] }, wrong: (a: string) => (a === 'higher' ? 'lower' : 'higher') },
  { id: 'step-size', kind: 'step-size', params: { register: [48, 72], timbres: ['piano'] }, wrong: (a: string) => (a === 'half' ? 'whole' : 'half') },
  { id: 'note-name', kind: 'note-name', params: { set: 'accidentals', range: [48, 71] }, wrong: (a: string) => (a === 'C#/Db' ? 'D#/Eb' : 'C#/Db') },
  { id: 'chord-id', kind: 'chord-id', params: { chords: ['I', 'IV', 'V'], register: [48, 72], timbres: ['piano'] }, wrong: (a: string) => (a === 'I' ? 'V' : 'I') },
  { id: 'key-signature', kind: 'key-signature', params: { keys: 'all' }, wrong: (a: string) => (a === 'C' ? 'G' : 'C') },
  { id: 'tonic-name', kind: 'tonic-name', params: { register: [48, 76], timbres: ['piano'] }, wrong: (a: string) => (a === 'C' ? 'D' : 'C') },
  { id: 'mode-id', kind: 'mode-id', params: { modes: ['major', 'minor'], material: 'cadence', register: [48, 76], timbres: ['piano'] }, wrong: (a: string) => (a === 'major' ? 'minor' : 'major') },
  { id: 'triad-quality', kind: 'triad-quality', params: { qualities: ['major', 'minor', 'diminished', 'augmented'], register: [48, 72], timbres: ['piano'] }, wrong: (a: string) => (a === 'major' ? 'minor' : 'major') },
  { id: 'progression-id', kind: 'progression-id', params: { set: 'cadences', choices: ['authentic', 'plagal', 'half', 'deceptive'], bpm: [80, 100], style: 'pop', timbres: ['piano'] }, wrong: (a: string) => (a === 'deceptive' ? 'authentic' : 'deceptive') },
  { id: 'modulation', kind: 'modulation', params: { moves: ['up-half', 'up-whole', 'to-relative-minor', 'up-fourth'], bpm: [80, 100], style: 'pop', timbres: ['piano'] }, wrong: (a: string) => (a === 'up-half' ? 'up-fourth' : 'up-half') },
] as const;
const answers = kinds.map(({ wrong, ...t }) => {
  const q = generate(t, 7);
  const Answer = ANSWER_UI[t.kind];
  return (
    <div key={t.id} className="w-full">
      <p className="mb-2 text-sm text-muted">{t.kind}, wrong answer</p>
      <Answer q={q} phase="feedback" onAnswer={noop} onReplay={noop} onTonic={noop} selected={null} chosen={wrong(q.answer)} correct={false} lit={null} />
    </div>
  );
});
// A warm-up chord-id: a tap previewed IV, waiting for Check.
const ChordAnswer = ANSWER_UI['chord-id'];
answers.push(
  <div key="chord-id-preview" className="w-full">
    <p className="mb-2 text-sm text-muted">chord-id, warm-up with IV selected</p>
    <ChordAnswer q={generate(kinds[3], 7)} phase="answering" onAnswer={noop} onPreview={noop} onReplay={noop} onTonic={noop} selected="IV" chosen={null} correct={null} lit={null} />
  </div>,
);

// Hum: waiting for Reveal, and revealed (grade buttons).
const HumAnswer = ANSWER_UI.hum;
const hum = generate({ id: 'hum', kind: 'hum', params: { degrees: ['1', '3', '5'], register: [48, 76], timbres: ['piano'] } }, 7);
for (const revealed of [false, true])
  answers.push(
    <div key={`hum-${revealed}`} className="w-full">
      <p className="mb-2 text-sm text-muted">{revealed ? 'hum, revealed' : 'hum, before reveal'}</p>
      <HumAnswer q={hum} phase="answering" onAnswer={noop} onReveal={noop} onReplay={noop} onTonic={noop} selected={null} chosen={null} correct={null} lit={null} revealed={revealed} />
    </div>,
  );

// Dictation: empty slots while answering, checked with two notes wrong, and with one missed.
const DictationAnswer = ANSWER_UI.dictation;
const dictation = generate(
  { id: 'dictation', kind: 'dictation', params: { length: [8, 8], degrees: ['1', '2', '3', '4', '5', '6', '7'], start: 'tonic', maxLeap: 3, register: [48, 76], timbres: ['piano'], skill: 'melody.medium' } },
  25, // goes below home and above its octave, so the dots show
) as DictationQuestion;
const misheard = dictation.notes.map((d, i) => (i === 1 || i === 5 ? (d === '3' ? '4' : '3') : d)).join('-'); // a low and a high note missed
// Note 3 missed, an extra 1 at the end: lined up, only those two are marked.
const skipped = [...dictation.notes.filter((_, i) => i !== 2), '1'].join('-');
for (const [label, chosen] of [['dictation, answering', null], ['dictation, checked with mistakes', misheard], ['dictation, checked with a note missed', skipped]] as const)
  answers.push(
    <div key={label} className="w-full">
      <p className="mb-2 text-sm text-muted">{label}</p>
      <DictationAnswer q={dictation} phase={chosen ? 'feedback' : 'answering'} onAnswer={noop} onReplay={noop} onTonic={noop} selected={null} chosen={chosen} correct={chosen ? false : null} lit={null} />
    </div>,
  );

// Tap-beat: Start (or calibration first, on an uncalibrated device).
const TapAnswer = ANSWER_UI['tap-beat'];
const tapBeat = generate({ id: 'tap', kind: 'tap-beat', params: { target: 'beat', bpm: [90, 90], bars: 5, register: [48, 76], timbres: ['piano'] } }, 7);
answers.push(
  <div key="tap-beat" className="w-full">
    <p className="mb-2 text-sm text-muted">tap-beat, answering</p>
    <TapAnswer q={tapBeat} phase="answering" onAnswer={noop} onReplay={noop} onTonic={noop} selected={null} chosen={null} correct={null} lit={null} />
  </div>,
);

// ~12 weeks of mixed counts (0 to 12 a day) so every shade shows.
const day = 86_400_000;
const attempts: AttemptRecord[] = Array.from({ length: 84 }, (_, d) =>
  Array.from({ length: (d * 5) % 13 }, (_, i) => ({
    id: `0190a000-0000-7000-8000-${String(d * 20 + i).padStart(12, '0')}`,
    skillIds: ['degree-id'],
    templateId: 'dev',
    contentVersion: '000000000000',
    generatorVersion: 1,
    seed: i,
    params: {},
    key: 'C',
    timbre: 'piano',
    answer: '1',
    correct: true,
    selfGrade: null,
    latencyMs: 1000,
    clientTs: new Date(Date.now() - d * day).toISOString(),
  })),
).flat();

// A 3-minute song's waveform: a swelling tone with quieter bars.
const wavePeaks = Float32Array.from({ length: 1200 }, (_, i) => (i % 2 ? 1 : -1) * Math.abs(Math.sin(i / 90)) * (i % 160 < 120 ? 1 : 0.4));

function DevWidgets() {
  return (
    <main className="mx-auto max-w-3xl p-4">
      <h1 className="text-2xl font-semibold">Dev widgets</h1>
      <div className="mt-3 flex gap-2">
        <button type="button" onClick={() => setTheme('light')} className="rounded-full bg-raised px-4 py-2 ring-1 ring-line">
          Light
        </button>
        <button type="button" onClick={() => setTheme('dark')} className="rounded-full bg-raised px-4 py-2 ring-1 ring-line">
          Dark
        </button>
      </div>
      <Section title="DegreeBadge">
        {(['sm', 'md', 'lg'] as const).map((size) =>
          ([1, 2, 3, 4, 5, 6, 7] as const).map((d) => <DegreeBadge key={`${size}${d}`} degree={d} size={size} />),
        )}
      </Section>
      <Section title="AnswerPad">
        {pad('idle')}
        {pad('disabled', { disabled: true })}
        {pad('correct', { chosen: '3', correct: '3', disabled: true })}
        {pad('wrong', { chosen: '2', correct: '5', disabled: true })}
        {pad('lit', { lit: '4', disabled: true })}
      </Section>
      <Section title="Keyboard">
        <Keyboard labels="none" />
        <Keyboard labels="names" keyRef={sound.key} />
        <Keyboard labels="degrees" keyRef={sound.key} tonicMidi={60} lit={[60, 64, 67]} />
        <Keyboard labels="none" marked={60} />
      </Section>
      <Section title="Answers">{answers}</Section>
      <Section title="CircleOfFifths">
        <CircleOfFifths />
        <CircleOfFifths highlight="Eb" />
      </Section>
      <Section title="DiatonicChords">
        <DiatonicChords />
      </Section>
      <Section title="MasteryRing">
        <MasteryRing mastered={0} total={2} />
        <MasteryRing mastered={1} total={2} />
        <MasteryRing mastered={2} total={2} />
      </Section>
      <Section title="MasteryChecklist">
        {/* First session (all piano), passed on one day, and a theory skill part way. */}
        <div className="w-80 rounded-2xl bg-surface p-3 ring-1 ring-line">
          <MasteryChecklist title="Higher or lower" cls="ear" mastery={{ trials: 20, accuracy: 1, keys: 12, timbres: 1, days: 1, passed: false, mastered: false }} />
        </div>
        <div className="w-80 rounded-2xl bg-surface p-3 ring-1 ring-line">
          <MasteryChecklist title="Degree 5" cls="ear" mastery={{ trials: 20, accuracy: 0.95, keys: 5, timbres: 3, days: 1, passed: true, mastered: false }} />
        </div>
        <div className="w-80 rounded-2xl bg-surface p-3 ring-1 ring-line">
          <MasteryChecklist title="White keys" cls="theory" mastery={{ trials: 8, accuracy: 0.75, keys: 1, timbres: 1, days: 1, passed: false, mastered: false }} />
        </div>
      </Section>
      <Section title="SoundGate">
        {(['locked', 'loading', 'interrupted', 'ready'] as const).map((s) => (
          <div key={s} className="w-full">
            <p className="mb-2 text-sm text-muted">{s}</p>
            <SoundGate state={s} size="compact">
              <span>(children, sound is ready)</span>
            </SoundGate>
          </div>
        ))}
      </Section>
      <Section title="Waveform">
        <Waveform peaks={wavePeaks} durationSec={180} position={0} onSeek={noop} />
        <Waveform peaks={wavePeaks} durationSec={180} position={72} onSeek={noop} />
        <Waveform peaks={wavePeaks} durationSec={180} position={50} onSeek={noop} loop={{ start: 40, end: 64 }} onLoopChange={noop} />
      </Section>
      <Section title="AudioCheck">
        <AudioCheck onDone={noop} />
      </Section>
      <Section title="PracticeCalendar">
        <PracticeCalendar attempts={attempts} tzOffsetMin={-new Date().getTimezoneOffset()} />
      </Section>
    </main>
  );
}

export const Route = createLazyRoute('/dev/widgets')({ component: DevWidgets });
