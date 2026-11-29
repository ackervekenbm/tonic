// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { Trans, useLingui } from '@lingui/react/macro';
import { cadence, phrase, tonicMidiInRange, type Degree, type Key } from '@tonic/engine';
import type { AttemptRecord } from '@tonic/shared';
import { Delete, Pause, Play } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AnswerPad, isTyping } from '../components/AnswerPad';
import { DegreeBadge } from '../components/DegreeBadge';
import { useAttemptLog } from '../components/Shell';
import { audio, useAudioState } from '../lib/audio';
import { useKeyName } from './FindKey';
import { parseKey, SONG_TEMPLATE, type SongKey } from './songAttempt';
import { updateSong, type SongMeta } from './store';

export const MAX_NOTES = 16;
const DEGREES: Degree[] = ['1', '2', '3', '4', '5', '6', '7'];
const REGISTER = [55, 79] as const; // home between G3 and F♯4, so 1–7 sit where most tunes do
const pill =
  'inline-flex h-11 items-center gap-2 rounded-full bg-raised px-5 font-medium ring-1 ring-line transition-transform duration-[var(--dur-fast)] hover:bg-line active:scale-95 disabled:opacity-60';

/** The learner's most recent "Find the key" answer for this song; Not sure (`A:?`) counts as major. */
export function lastAnswer(attempts: AttemptRecord[], fingerprint: string): SongKey | null {
  const mine = attempts.filter((a) => a.templateId === SONG_TEMPLATE && a.params?.song === fingerprint.slice(0, 16));
  const last = mine.reduce<AttemptRecord | null>((b, a) => (!b || a.clientTs > b.clientTs ? a : b), null);
  return last ? parseKey(last.key.replace(/:\?$/, ':major')) : null;
}

/**
 * "Find notes": a degree pad in the song's key (verified, else the learner's last answer) to match a looped phrase
 * note by note, and a row of slots to write it down. Not graded; the notes stay with the song on this device.
 */
export function FindNotes({
  song,
  userId,
  verifiedKey,
  checkedKey,
  onFindKey,
  playing,
  onToggle,
  toggleDisabled,
  intro,
}: {
  song: SongMeta;
  userId: string;
  verifiedKey: string | null;
  /** An answer checked on this page just now: newer than any logged one, and there before it is self-graded. */
  checkedKey?: SongKey | null;
  onFindKey: () => void;
  /** The song's playback, so the panel can play and pause it, and pause it under "Play my notes". */
  playing: boolean;
  onToggle: () => void;
  /** As the page's Play button: the file can't be played. (Sound not ready is the SoundGate's.) */
  toggleDisabled?: boolean;
  /** Shown once there is a key to work in. */
  intro?: ReactNode;
}) {
  const { t } = useLingui();
  const log = useAttemptLog();
  const keyName = useKeyName();
  const [answered, setAnswered] = useState<SongKey | null>(null);
  const [notes, setNotes] = useState<Degree[]>(song.notes ?? []);
  const [sounding, setSounding] = useState<number | null>(null);
  const [said, setSaid] = useState('');
  const panel = useRef<HTMLDivElement>(null);
  const run = useRef<{ stop(): void; timers: ReturnType<typeof setTimeout>[] } | null>(null);
  // Bumped by every stop: "Play my notes" still waiting for the sounds then never plays.
  const gen = useRef(0);
  const sound = useAudioState();

  useEffect(() => {
    let live = true;
    const load = () =>
      void log.all().then(
        (all) => live && setAnswered(lastAnswer(all, song.fingerprint)),
        (err: unknown) => console.error('attempts unavailable', err),
      );
    load();
    const off = log.subscribe(load);
    return () => {
      live = false;
      off();
    };
  }, [log, song.fingerprint]);

  const stop = () => {
    gen.current++;
    run.current?.stop();
    run.current?.timers.forEach(clearTimeout);
    run.current = null;
    setSounding(null);
  };
  useEffect(() => () => stop(), []);

  const write = (ns: Degree[]) => {
    setNotes(ns);
    setSaid(ns.length === 1 ? t`1 note` : t`${ns.length} notes`);
    updateSong(userId, song.fingerprint, { notes: ns }).catch((err: unknown) => console.error('saving the notes failed', err));
  };
  const latest = useRef({ notes, write });
  latest.current = { notes, write };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Only from this panel or nowhere in particular: a loop handle or another tool keeps its Backspace.
      if (e.key !== 'Backspace' || e.repeat || isTyping(e.target)) return;
      if (e.target !== document.body && !(e.target instanceof Node && panel.current?.contains(e.target))) return;
      const { notes, write } = latest.current;
      if (notes.length) write(notes.slice(0, -1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const songKey = verifiedKey ? parseKey(verifiedKey) : (checkedKey ?? answered);
  if (!songKey)
    return (
      <div className="grid justify-items-start gap-3">
        <p>
          <Trans>Find the key first: the degrees are counted from home.</Trans>
        </p>
        <button type="button" className={pill} onClick={onFindKey}>
          <Trans>Go to Find the key</Trans>
        </button>
      </div>
    );
  // Any mode: the pad, the cadence and the badges follow it (♭3 in minor).
  const key: Key = { tonic: songKey.tonic, mode: songKey.mode };
  const tonicMidi = tonicMidiInRange(key, REGISTER[0], REGISTER[1]);
  const name = keyName(songKey);
  const full = notes.length >= MAX_NOTES;
  const playMine = () => {
    stop();
    if (playing) onToggle(); // the song would cover the cadence
    // The tap unlocks audio itself, and the notes play once the piano is in.
    if (sound !== 'ready') {
      const id = gen.current;
      return void audio.unlock().then(
        () => id === gen.current && playNotes(),
        (err: unknown) => console.error('audio unlock failed', err),
      );
    }
    playNotes();
  };
  const playNotes = () => {
    const context = cadence(key, tonicMidi);
    const start = Math.max(...context.map((e) => e.time + e.duration)) + 0.4;
    const events = phrase(key, tonicMidi, notes, start);
    const handle = audio.play([...context, ...events], 'piano');
    const at = (time: number) => (handle.startsAt + time - audio.currentTime()) * 1000;
    const last = events.at(-1)!;
    run.current = {
      stop: handle.stop,
      timers: [...events.map((e, i) => setTimeout(() => setSounding(i), at(e.time))), setTimeout(() => setSounding(null), at(last.time + last.duration))],
    };
  };

  return (
    <div ref={panel} className="grid gap-4">
      {intro}
      <p className="text-muted">
        {verifiedKey ? <Trans>Degrees in {name}, the key you verified.</Trans> : <Trans>Degrees in {name}, from your last answer.</Trans>}
      </p>
      <p aria-live="polite" className="sr-only">
        {said}
      </p>
      {notes.length === 0 && (
        <p className="text-sm text-muted">
          <Trans>No notes yet.</Trans>
        </p>
      )}
      <div role="list" aria-label={t`Your notes`} className="flex min-h-10 flex-wrap gap-2">
        {notes.map((d, i) => (
          <span key={i} role="listitem" data-playing={sounding === i || undefined} className={`rounded-xl ${sounding === i ? 'ring-4 ring-fg ring-offset-2 ring-offset-bg' : ''}`}>
            <DegreeBadge degree={Number(d) as 1} mode={key.mode} />
          </span>
        ))}
      </div>
      {full && (
        <p className="text-sm text-muted">
          <Trans>That's 16 notes, the most a phrase can hold here.</Trans>
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <button type="button" className={pill} disabled={toggleDisabled} onClick={onToggle}>
          {playing ? <Pause aria-hidden className="size-4" /> : <Play aria-hidden className="size-4" />}
          {playing ? <Trans>Pause the song</Trans> : <Trans>Play the song</Trans>}
        </button>
        <button type="button" className={pill} disabled={notes.length === 0} onClick={() => write(notes.slice(0, -1))}>
          <Delete aria-hidden className="size-4" />
          <Trans>Backspace</Trans>
        </button>
        <button type="button" className={pill} disabled={notes.length === 0} onClick={() => (stop(), write([]))}>
          <Trans>Clear</Trans>
        </button>
        <button type="button" className={pill} disabled={notes.length === 0} onClick={playMine}>
          <Play aria-hidden className="size-4" />
          <Trans>Play my notes</Trans>
        </button>
      </div>
      <AnswerPad
        choices={DEGREES}
        onAnswer={(d) => !full && write([...notes, d])}
        onReplay={() => {}} // Space is the song's Play/Pause here
        onTonic={() => audio.playNow(tonicMidi, 'piano')}
        disabled={false}
        sound={{ key, tonicMidi, timbre: 'piano' }}
        compact
      />
    </div>
  );
}
