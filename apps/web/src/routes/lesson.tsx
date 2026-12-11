// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { Trans, useLingui } from '@lingui/react/macro';
import { createLazyRoute, Link } from '@tanstack/react-router';
import type { Lesson } from '@tonic/content';
import { arrangement, bassHome, beatGrid, cadence, modulationMaterial, MODULATION_RANGE, type ModulationMove, degreeToMidi, fromAnchor, generate, KEYS, newSeed, createRng, romanLabel, tonicMidiInRange, triad, triadNotes, type Degree, type Mode, type NoteEvent, type Quality, type Roman, type Style, type TapBeatQuestion } from '@tonic/engine';
import { ArrowLeft, Play, Square } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { AnchorPicker } from '../components/AnchorPicker';
import { CircleOfFifths } from '../components/CircleOfFifths';
import { DegreeBadge } from '../components/DegreeBadge';
import { DiatonicChords } from '../components/DiatonicChords';
import { Keyboard } from '../components/Keyboard';
import { TapCalibration } from '../components/TapCalibration';
import { getAnchor } from '../lib/anchor';
import { audio, useAudioState } from '../lib/audio';
import { useSession } from '../lib/auth';
import { useTapOffset } from '../lib/tapOffset';
import { isPassed, testTemplates, type LessonProgress } from '../progress/lessonProgress';
import { markSeen } from '../progress/seen';
import { useProgress } from '../progress/useProgress';
import { findLesson } from '../practice/usePracticeSession';
import { useTitle } from '../lib/title';

const unlockFailed = (err: unknown) => console.error('audio unlock failed', err);
const STEP = 0.6; // seconds between melody notes
const pill =
  'inline-flex h-11 items-center gap-2 rounded-full bg-raised px-5 font-medium ring-1 ring-line transition-transform duration-[var(--dur-fast)] hover:bg-line active:scale-95';

type Example = {
  label: string;
  play: 'cadence' | { cadence: true; mode?: Mode; natural?: true } | { degrees: Degree[]; keys?: number; voice?: 'bass'; anchor?: true; mode?: Mode; tonic?: number; natural?: true } | { phrase: Degree[]; keys?: number; mode?: Mode; tonic?: number; drone?: true; octaves?: number[]; natural?: true } | { chords: Roman[]; keys?: number } | { triad: { root: number; quality: Quality } } | { notes: number[]; chord?: number[] } | { groove: { bpm: number; bars: number; arrangement?: true } }
    | { arrangement: { progression: Roman[]; bpm: number; bars: number; style: Style; keys?: number; mode?: Mode; tonic?: number } }
    | { modulation: { move: ModulationMove; bpm: number; style: Style } };
};

// C3 to C4, so all seven steps show, the last half step B to C included.
const C_MAJOR = [48, 50, 52, 53, 55, 57, 59, 60];
// A3 to A4, the same white keys from A.
const A_MINOR = [57, 59, 60, 62, 64, 65, 67, 69];


/** One example's play button and badges. Sound and lights are owned by LessonPage, so only one example runs at a time. */
/** `loading`: Play was tapped while the sounds load; it plays once they're in. `sounding`: it plays now, so Play is Stop. */
function ExamplePage({ label, play, lit, onPlay, onStop, loading, sounding }: Example & { lit: string | null; onPlay: () => void; onStop: () => void; loading: boolean; sounding: boolean }) {
  const dim = (x: string) => `transition-opacity duration-[var(--dur-fast)] ${lit === x ? '' : lit ? 'opacity-40' : 'opacity-90'}`;
  return (
    // Stacked on a phone, so the caption keeps its width; in a row from sm up.
    <div className="flex flex-col items-start gap-3 rounded-2xl bg-surface p-4 ring-1 ring-line sm:flex-row sm:items-center sm:gap-4">
      <button type="button" onClick={sounding ? onStop : onPlay} aria-busy={loading} className={`${pill} shrink-0 ${sounding ? 'ring-2 ring-accent' : ''}`}>
        {sounding ? <Square aria-hidden className="size-4 fill-current" /> : <Play aria-hidden className={`size-4 ${loading ? 'animate-pulse' : ''}`} />}
        {loading ? <Trans>Loading sounds…</Trans> : sounding ? <Trans>Stop</Trans> : <Trans>Play</Trans>}
      </button>
      <p className="min-w-0 text-sm text-muted sm:flex-1">{label}</p>
      {play !== 'cadence' && 'degrees' in play && (
        // Degrees rise, so each shows once, in order.
        <div className="flex flex-wrap gap-1.5">
          {[...new Set(play.degrees)].map((d) => (
            <span key={d} className={dim(d)}>
              <DegreeBadge degree={Number(d) as 1} size="md" mode={play.mode} />
            </span>
          ))}
        </div>
      )}
      {play !== 'cadence' && 'phrase' in play && (
        // A phrase in play order, each note lit by its place, a dot under a low note and over a high one.
        <div className="flex flex-wrap gap-1.5">
          {play.phrase.map((d, i) => (
            <span key={i} className={dim(`@${i}`)}>
              <DegreeBadge degree={Number(d) as 1} size="md" mode={play.mode} octave={play.octaves?.[i] ?? 0} />
            </span>
          ))}
        </div>
      )}
      {play !== 'cadence' && 'groove' in play && (
        <div aria-hidden className="flex gap-2 text-lg font-semibold tabular-nums">
          {['1', '2', '3', '4'].map((n) => (
            <span key={n} className={lit === n ? '' : 'text-muted'}>
              {n}
            </span>
          ))}
        </div>
      )}
      {play !== 'cadence' && ('chords' in play || 'arrangement' in play) && (
        <div className="flex flex-wrap gap-1.5">
          {[...new Set('chords' in play ? play.chords : play.arrangement.progression.map((r) => romanLabel(r, play.arrangement.mode)))].map((c) => (
            <span key={c} className={`${dim(c)} grid h-9 min-w-9 place-content-center rounded-full bg-raised px-2 font-semibold ring-1 ring-line`}>
              {'chords' in play ? romanLabel(c as Roman) : c}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Plays a cadence (then the degrees, phrase or chords, if any) in `keys` distinct random keys of its `mode` (none: major), or in `tonic`'s key, back to back; `onLit` follows
 * the sounding degree or chord. `anchor`: the degrees are followed by the learner's anchor note. An `arrangement` plays
 * its full-band loop instead, in the same choice of keys.
 */
export function playExample(play: Example['play'], onLit: (d: string | null) => void, anchorMidi: number, onEnd: () => void = () => {}) {
  // `onEnd` once the last sound has died away, as heard.
  let ends = 0;
  const sound: typeof audio.play = (events, timbre) => {
    const r = audio.play(events, timbre);
    ends = Math.max(ends, r.endsAt);
    return r;
  };
  const timers = scheduleExample(play, onLit, anchorMidi, sound);
  return [...timers, setTimeout(onEnd, (ends + audio.outputLatency() - audio.currentTime()) * 1000)];
}

function scheduleExample(play: Example['play'], onLit: (d: string | null) => void, anchorMidi: number, sound: typeof audio.play) {
  if (play !== 'cadence' && 'groove' in play) {
    // A beat-tapping groove as the exercise plays it, on piano.
    const { bpm, bars, arrangement: band } = play.groove;
    const params = { target: 'beat', bpm: [bpm, bpm], bars, register: [48, 76], timbres: ['piano'], ...(band && { groove: 'arrangement' }) };
    const q = generate({ id: 'example', kind: 'tap-beat', params }, newSeed()) as TapBeatQuestion;
    const { startsAt } = sound(q.groove, 'piano');
    // Lit when heard, not when scheduled: outputLatency covers the trip to the speaker (large on Bluetooth).
    const at = (t: number) => (startsAt + t + audio.outputLatency() - audio.currentTime()) * 1000;
    // The count lights along: 1 to 4 in each bar.
    const beats = beatGrid(bpm, bars);
    return [...beats.map((t, i) => setTimeout(() => onLit(String((i % 4) + 1)), at(t))), setTimeout(() => onLit(null), at(beats.length * (60 / bpm)))];
  }
  if (play !== 'cadence' && 'arrangement' in play) {
    // The loop in each key, a breath between keys, its numeral lit bar by bar.
    const { progression, bpm, bars, style, keys = 1, mode, tonic } = play.arrangement;
    const rng = createRng(newSeed());
    const pool = KEYS[mode ?? 'major'].filter((k) => tonic === undefined || k.tonic === tonic);
    const bar = (4 * 60) / bpm;
    const events: NoteEvent[] = [];
    const lights: { time: number; label: string }[] = [];
    for (let n = 0; n < (tonic === undefined ? keys : 1); n++) {
      const key = pool.splice(pool.indexOf(rng.pick(pool)), 1)[0]!;
      const offset = n * (bars * bar + 0.8);
      const loop = arrangement({ key, progression, bpm, bars, style, seed: rng.int(0, 2 ** 31 - 1), tonicMidi: tonicMidiInRange(key, 52, 75) }); // as progression-id
      events.push(...loop.map((e) => ({ ...e, time: e.time + offset })));
      for (let b = 0; b < bars; b++) lights.push({ time: offset + b * bar, label: romanLabel(progression[b % progression.length]!, mode) });
    }
    const { startsAt } = sound(events, 'piano');
    const at = (t: number) => (startsAt + t + audio.outputLatency() - audio.currentTime()) * 1000;
    return lights.flatMap((l) => [setTimeout(() => onLit(l.label), at(l.time)), setTimeout(() => onLit(null), at(l.time + bar))]);
  }
  if (play !== 'cadence' && 'modulation' in play) {
    // As the exercise plays it: four bars in a random major key, then four in the new one.
    const { move, bpm, style } = play.modulation;
    const rng = createRng(newSeed());
    const key = rng.pick(KEYS.major);
    sound(modulationMaterial({ key, tonicMidi: tonicMidiInRange(key, ...MODULATION_RANGE), bpm, seed: rng.int(0, 2 ** 31 - 1), timbre: 'piano', params: { style } }, move), 'piano');
    return [];
  }
  if (play !== 'cadence' && 'triad' in play) {
    sound(triadNotes(play.triad.root, play.triad.quality), 'piano');
    return [];
  }
  if (play !== 'cadence' && 'notes' in play) {
    // Notes come in pairs (two to compare), so each pair gets a breath after it; `chord` is held under them all.
    const notes = play.notes.map((midi, i) => ({ midi, time: i * STEP + Math.floor(i / 2) * STEP, duration: STEP * 0.9, velocity: 0.8 }));
    const held = Math.max(...notes.map((e) => e.time + e.duration));
    sound([...(play.chord ?? []).map((midi) => ({ midi, time: 0, duration: held, velocity: 0.6 })), ...notes], 'piano');
    return [];
  }
  const rng = createRng(newSeed());
  const phrase = play !== 'cadence' && 'phrase' in play;
  const degrees = play !== 'cadence' && 'degrees' in play ? play.degrees : phrase ? play.phrase : [];
  const chords = play !== 'cadence' && 'chords' in play ? play.chords : [];
  const bass = play !== 'cadence' && 'voice' in play && play.voice === 'bass';
  const mode = play !== 'cadence' && 'mode' in play ? play.mode : undefined;
  const fixed = play !== 'cadence' && 'tonic' in play ? play.tonic : undefined;
  const pool = KEYS[mode ?? 'major'].filter((k) => fixed === undefined || k.tonic === fixed);
  const events: NoteEvent[] = [];
  const lights: { time: number; duration: number; label: string }[] = [];
  let offset = 0;
  const keys = play === 'cadence' || 'cadence' in play || fixed !== undefined ? 1 : (play.keys ?? 1);
  for (let n = keys; n > 0; n--) {
    const key = pool.splice(pool.indexOf(rng.pick(pool)), 1)[0]!;
    const tonic = tonicMidiInRange(key, 48, 76);
    const drone = play !== 'cadence' && 'drone' in play;
    // A drone example has no cadence: a low home sounds alone for a second, then stays under the phrase.
    const ctx = drone ? [] : cadence(key, tonic, play !== 'cadence' && 'natural' in play);
    const end = drone ? 0.5 : Math.max(...ctx.map((e) => e.time + e.duration));
    // The line only rises (a 1 after 7 is home an octave up), a phrase stays in the octave above home unless `octaves` moves a note; the bass starts from its home, as degree-id plays it.
    let prev = 0;
    const melody = degrees.map((d, i) => {
      let midi = degreeToMidi(key, d, bass ? bassHome(tonic) : tonic);
      while (!phrase && midi < prev) midi += 12;
      if (phrase && 'octaves' in play) midi += 12 * (play.octaves?.[i] ?? 0);
      prev = midi;
      return { midi, time: end + 0.5 + i * STEP, duration: STEP * 0.9, velocity: 0.8 };
    });
    // Each chord on its own, held, with a breath between them.
    const held = chords.map((c, i) => ({ label: c, time: end + 0.5 + i * 1.6, duration: 1.2, midis: triad(key, c, tonic) }));
    const shift = (e: NoteEvent) => ({ ...e, time: e.time + offset });
    // With the anchor: the line moves by octaves so home sits at anchor + the counted distance, then the anchor sounds.
    const anchored = play !== 'cadence' && 'anchor' in play;
    const octaves = anchored ? anchorMidi + fromAnchor(tonic, anchorMidi) - tonic : 0;
    events.push(...ctx.map(shift), ...melody.map((e) => shift({ ...e, midi: e.midi + octaves })));
    if (drone) events.push(shift({ midi: tonic - 12, time: 0, duration: end + 0.5 + degrees.length * STEP + 0.5, velocity: 0.5 }));
    if (anchored) events.push(shift({ midi: anchorMidi, time: end + 0.5 + degrees.length * STEP + 0.4, duration: 1.2, velocity: 0.8 }));
    for (const h of held) events.push(...h.midis.map((midi) => shift({ midi, time: h.time, duration: h.duration, velocity: 0.8 })));
    // A phrase lights its notes by place (`@<i>`), as degrees repeat; a rising line by degree.
    melody.forEach((e, i) => lights.push({ time: e.time + offset, duration: e.duration, label: phrase ? `@${i}` : degrees[i]! }));
    held.forEach((h) => lights.push({ time: h.time + offset, duration: h.duration, label: h.label }));
    offset = Math.max(...events.map((e) => e.time + e.duration)) + 0.8;
  }
  const { startsAt } = sound(events, 'piano');
  const at = (t: number) => (startsAt + t + audio.outputLatency() - audio.currentTime()) * 1000;
  return lights.flatMap((l) => [setTimeout(() => onLit(l.label), at(l.time)), setTimeout(() => onLit(null), at(l.time + l.duration))]);
}

/** This device's tap offset, calibrated here when there is none yet. */
function CalibrationPage() {
  const offset = useTapOffset();
  const [open, setOpen] = useState(offset === null);
  return (
    <div className="grid gap-3 rounded-2xl bg-surface p-4 ring-1 ring-line">
      {/* Once open, the calibration says the result itself. */}
      {open ? (
        <TapCalibration />
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <p className="font-medium">
            <Trans>Calibrated for this device</Trans>
          </p>
          <button type="button" className={pill} onClick={() => setOpen(true)}>
            <Trans>Recalibrate</Trans>
          </button>
        </div>
      )}
    </div>
  );
}

function LessonPage({ lessonId }: { lessonId: string }) {
  const lesson = findLesson(lessonId);
  const { t } = useLingui();
  useTitle(lesson?.title ?? t`Not found`);
  const userId = useSession().data?.user.id ?? '';
  const { loaded, lessons } = useProgress();
  const [playing, setPlaying] = useState<{ page: number; lit: string | null } | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  // Bumped by every stop (another Play, leaving the page): a Play still waiting for the sounds then never plays.
  const gen = useRef(0);
  const [pending, setPending] = useState<number | null>(null);
  const [sounding, setSounding] = useState<number | null>(null);
  const stop = () => {
    gen.current++;
    timers.current.forEach(clearTimeout);
    timers.current = [];
    audio.stopAll();
    setPlaying(null);
    setPending(null);
    setSounding(null);
  };
  // Leaving the page (or switching lesson) silences it and drops its timers.
  useEffect(() => stop, [lessonId]);
  // A lesson with nothing to practise is seen once opened.
  useEffect(() => {
    if (lesson && !lesson.exercises.length) markSeen(userId, lessonId);
  }, [lesson, userId, lessonId]);
  const sound = useAudioState();
  const unlockOnTap = sound === 'locked' || sound === 'interrupted' ? () => void audio.unlock().catch(unlockFailed) : undefined;
  // Play unlocks audio itself (a click may, on mobile) and plays once the piano is in, so no page needs a sound pill.
  const start = (page: number, play: Example['play']) => {
    stop();
    const go = () => {
      setSounding(page);
      timers.current = playExample(play, (lit) => setPlaying({ page, lit }), getAnchor(userId).midi, () => setSounding(null));
    };
    if (sound === 'ready') return go();
    const id = gen.current;
    setPending(page);
    audio.unlock().then(
      () => {
        if (id !== gen.current) return;
        setPending(null);
        go();
      },
      (err: unknown) => {
        if (id === gen.current) setPending(null);
        unlockFailed(err);
      },
    );
  };
  if (!lesson)
    return (
      <section className="grid min-h-[50dvh] place-content-center justify-items-center gap-5 text-center">
        <p className="text-xl font-semibold">
          <Trans>We couldn't find that lesson.</Trans>
        </p>
        <Link to="/learn" className={pill}>
          <Trans>Back to Learn</Trans>
        </Link>
      </section>
    );
  return (
    // Any tap on the page unlocks audio too, so the first key pressed on a keyboard figure sounds: on pointerdown, before
    // the key plays (enough on desktop), and again on click, which is what unlocks on a touch screen.
    <article className="pt-6 lg:pt-0" onPointerDownCapture={unlockOnTap} onClickCapture={unlockOnTap}>
      <Link to="/learn" className="-ml-1 inline-flex h-11 items-center gap-2 px-1 text-sm text-muted hover:text-fg">
        <ArrowLeft aria-hidden className="size-4" />
        <Trans>Learn</Trans>
      </Link>
      <h1 className="mt-1 text-3xl font-semibold tracking-tight text-balance">{lesson.title}</h1>
      <div className="mt-8 grid gap-6">
        {lesson.pages.map((p, i) =>
          p.type === 'text' ? (
            <div key={i} className="grid gap-3 text-lg leading-relaxed text-balance">
              {p.paragraphs.map((t, j) => (
                <p key={j}>{t}</p>
              ))}
            </div>
          ) : p.type === 'figure' ? (
            // Always drawn (naming keys needs no sound); the page's first tap unlocks audio.
            p.figure === 'keyboard' ? (
              <div key={i} className="grid justify-items-start gap-3">
                <Keyboard labels="names" blackNames playOnPress lit={p.lit} />
              </div>
            ) : p.figure === 'major-scale' ? (
              <figure key={i} aria-labelledby={`scale-${i}`} className="grid justify-items-start gap-3">
                <Keyboard labels="names" playOnPress lit={C_MAJOR} />
                <figcaption id={`scale-${i}`} className="text-sm text-muted">
                  <Trans>C major, from C3 up to C4: whole, whole, half, whole, whole, whole, half (W W H W W W H).</Trans>
                </figcaption>
              </figure>
            ) : p.figure === 'minor-scale' ? (
              <figure key={i} aria-labelledby={`scale-${i}`} className="grid justify-items-start gap-3">
                <Keyboard labels="names" playOnPress lit={A_MINOR} />
                <figcaption id={`scale-${i}`} className="text-sm text-muted">
                  <Trans>A minor, from A3 up to A4: whole, half, whole, whole, half, whole, whole (W H W W H W W). The same white keys as C major, its relative major.</Trans>
                </figcaption>
              </figure>
            ) : p.figure === 'diatonic-chords' ? (
              <div key={i} className="grid justify-items-start gap-3">
                <DiatonicChords />
              </div>
            ) : p.figure === 'circle-of-fifths' ? (
              <div key={i} className="grid justify-items-center">
                <CircleOfFifths />
              </div>
            ) : null
          ) : p.type === 'anchor-picker' ? (
            <div key={i} className="rounded-2xl bg-surface p-4 ring-1 ring-line">
              <AnchorPicker userId={userId} />
            </div>
          ) : p.type === 'tap-calibration' ? (
            <CalibrationPage key={i} />
          ) : p.type === 'song-lab' ? (
            <section key={i} aria-labelledby={`song-lab-${i}`} className="grid justify-items-start gap-3 rounded-2xl bg-surface p-4 ring-1 ring-line">
              <h2 id={`song-lab-${i}`} className="text-lg font-semibold">
                <Trans>Try it on your music</Trans>
              </h2>
              <p>
                {p.task === 'find-home' ? (
                  <Trans>Open a song you know in the Song lab, loop the chorus, and find home with the drone.</Trans>
                ) : p.task === 'full-workflow' ? (
                  <Trans>Pick a song you know well. Loop its chorus, find home with the drone and hum it, listen for the mode, then answer Find the key and Check.</Trans>
                ) : p.task === 'check-analyser' ? (
                  <Trans>Answer Find the key yourself, then Check: does the analyser agree? If it names another key, hum both homes over the drone.</Trans>
                ) : p.task === 'which-loop' ? (
                  <Trans>Loop your chorus and listen to the bass: which loop is it?</Trans>
                ) : p.task === 'major-or-minor' ? (
                  <Trans>Is your song major, minor or a mode? Open it in the Song lab, find home with the drone, then listen for the third, and for the 7 or the 6. Find the key asks you too.</Trans>
                ) : (
                  <Trans>Loop a short phrase, slow it down, and find its notes one by one.</Trans>
                )}
              </p>
              <p className="text-muted">
                <Trans>Open a song file you have: it stays on this device.</Trans>
              </p>
              <Link to="/song-lab" className={pill}>
                <Trans>Open the Song lab</Trans>
              </Link>
            </section>
          ) : (
            <ExamplePage key={`${lessonId}.${i}`} label={p.label} play={p.play as Example['play']} lit={playing?.page === i ? playing.lit : null} loading={pending === i} sounding={sounding === i} onPlay={() => start(i, p.play as Example['play'])} onStop={stop} />
          ),
        )}
      </div>
      {/* Rendered once progress is known, like every lesson link. */}
      {loaded && lesson.exercises.length > 0 && <LessonActions lesson={lesson} p={lessons.get(lessonId)!} userId={userId} />}
    </article>
  );
}

const big = 'inline-flex h-14 items-center rounded-full px-8 text-lg font-semibold transition-transform duration-[var(--dur-fast)] active:scale-[0.98]';
const bigPrimary = `${big} bg-accent text-on-accent`;
const bigSecondary = `${big} bg-raised ring-1 ring-line hover:bg-line`;

/**
 * What the lesson's progress calls for: a due re-test or review first; before the pass the test (first once practice
 * looks ready, else next to practice: it can be taken any time); after it, practice only. Hum only: practice only.
 */
function LessonActions({ lesson, p, userId }: { lesson: Lesson; p: LessonProgress; userId: string }) {
  const seen = () => markSeen(userId, lesson.id);
  const testable = testTemplates(lesson).length > 0;
  const check = p.due ?? (testable && !isPassed(p) ? 'test' : null);
  const testFirst = !!p.due || (check === 'test' && p.ready);
  const practise = (
    <Link to="/practice/$lessonId" params={{ lessonId: lesson.id }} onClick={seen} className={check && testFirst ? bigSecondary : bigPrimary}>
      <Trans>Start practice</Trans>
    </Link>
  );
  const take = check && (
    <Link to="/test/$lessonId" params={{ lessonId: lesson.id }} onClick={seen} className={testFirst ? bigPrimary : bigSecondary}>
      {check === 'retest' ? <Trans>Take the re-test</Trans> : check === 'review' ? <Trans>Take the review</Trans> : <Trans>Take the test</Trans>}
    </Link>
  );
  return (
    <div className="mt-10 grid justify-items-start gap-4">
      {check === 'test' && p.ready && p.recent && (
        <p className="text-muted tabular-nums">
          <Trans>
            Ready for the test? {p.recent.right} of your last {p.recent.of} right.
          </Trans>
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        {testFirst ? (
          <>
            {take}
            {practise}
          </>
        ) : (
          <>
            {practise}
            {take}
          </>
        )}
      </div>
    </div>
  );
}

export const Route = createLazyRoute('/_app/learn/$lessonId')({
  component: () => <LessonPage lessonId={Route.useParams().lessonId} />,
});
