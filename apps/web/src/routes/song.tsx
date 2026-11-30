// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { Trans, useLingui } from '@lingui/react/macro';
import { createLazyRoute, Link, useNavigate } from '@tanstack/react-router';
import { ArrowLeft, Pause, Pencil, Play, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { PitchClass } from '@tonic/engine';
import { DronePicker } from '../components/DronePicker';
import { formatTime, Waveform, type LoopEdge } from '../components/Waveform';
import { audio, useAudioState } from '../lib/audio';
import { useSession } from '../lib/auth';
import { FindKey } from '../songs/FindKey';
import { FindNotes } from '../songs/FindNotes';
import { deleteSong, getSong, renameSong, TITLE_MAX, type SongMeta } from '../songs/store';
import { removeFromAccount, pushSong } from '../sync/songs';
import type { SongKey } from '../songs/songAttempt';
import { useAnalysis } from '../songs/useAnalysis';
import { useSongPlayer } from '../songs/useSongPlayer';
import { useTitle } from '../lib/title';

const unlock = () => void audio.unlock().catch((err: unknown) => console.error('audio unlock failed', err));
const isControl = (t: EventTarget | null) => t instanceof HTMLElement && !!t.closest('button, a, input, select, textarea');
const TOOLS_INTRO = 'tonic.songTools.intro';
const KEY_INTRO = 'tonic.findKey.intro';
const NOTES_INTRO = 'tonic.findNotes.intro';
const SPEEDS = [1, 0.85, 0.7, 0.5];
const NUDGE = 0.5; // seconds per arrow on a loop handle when not snapping
const END_MARGIN = 0.05; // a loop ends this far before the song, so `ended` can't fire before the wrap
const nearest = (beats: number[], sec: number) => beats.reduce((b, x) => (Math.abs(x - sec) < Math.abs(b - sec) ? x : b));
const pill =
  'inline-flex h-11 items-center gap-2 rounded-full bg-raised px-5 font-medium ring-1 ring-line transition-transform duration-[var(--dur-fast)] hover:bg-line active:scale-95 disabled:opacity-60';

const INTROS = [TOOLS_INTRO, KEY_INTRO, NOTES_INTRO];
// Storage can throw: then an intro is dismissed for this visit only.
const dismissedBefore = (id: string) => {
  try {
    return localStorage.getItem(id) === '1';
  } catch {
    return false;
  }
};

/** What a tool is for, until dismissed (remembered per device). Shown only while it is the page's current intro. */
function Intro({ show, onDone, children }: { show: boolean; onDone: () => void; children: ReactNode }) {
  if (!show) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-surface p-4 ring-1 ring-line">
      <p>{children}</p>
      <button type="button" className={pill} onClick={onDone}>
        <Trans>Got it</Trans>
      </button>
    </div>
  );
}

function SongView({ song, file, userId }: { song: SongMeta; file: Blob; userId: string }) {
  const { t } = useLingui();
  const player = useSongPlayer(file);
  const sound = useAudioState();
  const analysis = useAnalysis(userId, song, file);
  const beats = analysis.beats?.beats ?? [];
  const [snapOn, setSnapOn] = useState(true);
  const snapping = snapOn && beats.length > 0;
  const snap = (sec: number) => (snapping ? nearest(beats, sec) : sec);
  const [loop, setLoopState] = useState<{ start?: number; end?: number }>({});
  const [rate, setRate] = useState(1);
  const [home, setHome] = useState<{ pc: PitchClass } | null>(null);
  const [verifiedKey, setVerifiedKey] = useState(song.verifiedKey ?? null);
  const [checkedKey, setCheckedKey] = useState<SongKey | null>(null);
  const keyHeading = useRef<HTMLHeadingElement>(null);
  // One first-use intro at a time, in page order: the first not yet dismissed. Never switched by a tap, so nothing
  // moves under a finger.
  const [dismissed, setDismissed] = useState(() => new Set(INTROS.filter(dismissedBefore)));
  const current = INTROS.find((id) => !dismissed.has(id));
  const intro = (id: string) => ({
    show: current === id,
    onDone: () => {
      setDismissed((d) => new Set(d).add(id));
      try {
        localStorage.setItem(id, '1');
      } catch {
        // Not persisted.
      }
    },
  });

  const { setLoop } = player;
  useEffect(() => setLoop(loop.start !== undefined && loop.end !== undefined ? { start: loop.start, end: loop.end } : null), [loop, setLoop]);
  // A handle never crosses the other one.
  const lastEnd = song.durationSec - END_MARGIN;
  const moveEdge = (edge: LoopEdge, sec: number) => {
    const at = Math.min(snap(sec), lastEnd);
    if (edge === 'start' ? loop.end === undefined || at < loop.end : loop.start === undefined || at > loop.start) setLoopState({ ...loop, [edge]: at });
  };
  // Set A starts over when it passes B; Set B before A swaps them, and on A's beat takes the next beat.
  const setA = () => {
    const at = Math.min(snap(player.position), lastEnd);
    setLoopState({ start: at, end: loop.end !== undefined && loop.end > at ? loop.end : undefined });
  };
  const setB = () => {
    let at = Math.min(snap(player.position), lastEnd);
    if (snapping && at === loop.start) at = Math.min(beats.find((b) => b > at) ?? at, lastEnd);
    if (loop.start === undefined || at > loop.start) setLoopState({ ...loop, end: at });
    else if (at < loop.start) setLoopState({ start: at, end: loop.start });
  };
  const [title, setTitle] = useState(song.title);
  useTitle(title.trim() || song.title);
  const saved = useRef(song.title);
  const typed = useRef(song.title);
  typed.current = title;

  // Space plays and pauses; on a focused link, button or field it keeps its own meaning.
  const { toggle } = player;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.code !== 'Space' && e.key !== ' ') || isControl(e.target)) return;
      e.preventDefault();
      if (!e.repeat) toggle();
    };
    // Any key unlocks audio too (degree keys in Find notes, T): in the capture phase, before the panels' own handlers.
    const onAnyKey = () => (sound === 'locked' || sound === 'interrupted') && unlock();
    window.addEventListener('keydown', onAnyKey, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onAnyKey, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [toggle, sound]);

  // Saves on blur, Enter and leaving the page; an emptied title goes back to the last one.
  const save = useCallback(() => {
    const next = typed.current.trim();
    if (!next || next === saved.current) return false;
    saved.current = next;
    renameSong(userId, song.fingerprint, next)
      .then(() => pushSong(userId, song.fingerprint))
      .catch((err: unknown) => console.error('rename failed', err));
    return true;
  }, [userId, song.fingerprint]);
  useEffect(() => () => void save(), [save]);
  const saveTitle = () => {
    save();
    setTitle(saved.current);
  };
  const navigate = useNavigate();
  const [deleteFailed, setDeleteFailed] = useState(false);
  const removeEverywhere = async () => {
    if (!window.confirm(t`Remove ${saved.current}'s title and verified key from your account, and the file from this device? Devices that have the file keep their own copy.`)) return;
    setDeleteFailed(false);
    try {
      await removeFromAccount(userId, song.fingerprint);
      await deleteSong(userId, song.fingerprint);
      saved.current = typed.current = ''; // nothing left to save on the way out
      void navigate({ to: '/song-lab' });
    } catch (err) {
      console.error('removing a song from the account failed', err);
      setDeleteFailed(true);
    }
  };

  // Any tap on the page unlocks audio (pointerdown for desktop, click for touch screens), so every control just works:
  // Play, the drone, the keyboards. No "enable sound" pills.
  const unlockOnTap = sound === 'locked' || sound === 'interrupted' ? unlock : undefined;
  return (
    <section className="mx-auto grid max-w-2xl gap-6 pt-6 lg:pt-0" onPointerDownCapture={unlockOnTap} onClickCapture={unlockOnTap}>
      <Link to="/song-lab" className="-ml-1 inline-flex h-11 items-center gap-2 justify-self-start px-1 text-sm text-muted hover:text-fg">
        <ArrowLeft aria-hidden className="size-4" />
        <Trans>All songs</Trans>
      </Link>
      {/* A field, not a heading: framed, with a pencil, so it reads as editable. */}
      <label className="flex min-w-0 items-center gap-3 rounded-xl bg-surface px-3 ring-1 ring-line focus-within:outline-2 focus-within:outline-ring">
        <input
          aria-label={t`Title`}
          value={title}
          maxLength={TITLE_MAX}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={saveTitle}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          className="w-full min-w-0 flex-1 bg-transparent py-2 text-2xl font-semibold tracking-tight outline-none"
        />
        <Pencil aria-hidden className="size-5 shrink-0 text-muted" />
      </label>
      <Waveform
        peaks={song.peaks}
        durationSec={song.durationSec}
        position={player.position}
        onSeek={player.seek}
        loop={loop}
        onLoopChange={moveEdge}
        loopStep={snapping ? 60 / analysis.beats!.bpm : NUDGE}
      />
      <div className="flex items-center gap-4">
        <button type="button" onClick={toggle} disabled={player.failed} className={pill}>
          {player.playing ? <Pause aria-hidden className="size-4" /> : <Play aria-hidden className="size-4" />}
          {player.playing ? <Trans>Pause</Trans> : <Trans>Play</Trans>}
        </button>
        <p className="text-muted tabular-nums">
          {formatTime(player.position)} / {formatTime(song.durationSec)}
        </p>
      </div>
      {player.failed && (
        <p role="alert" className="text-danger">
          <Trans>Couldn't read this file. Try an MP3, M4A, WAV or FLAC.</Trans>
        </p>
      )}
      <Intro {...intro(TOOLS_INTRO)}>
        <Trans>Loop a phrase and slow it down to hear each note. The pitch stays the same.</Trans>
      </Intro>
      <section aria-labelledby="loop-h" className="grid gap-3">
        <h2 id="loop-h" className="text-lg font-semibold">
          <Trans>Loop</Trans>
        </h2>
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={setA} className={pill}>
            <Trans>Set A</Trans>
          </button>
          <button type="button" onClick={setB} className={pill}>
            <Trans>Set B</Trans>
          </button>
          <button type="button" onClick={() => setLoopState({})} disabled={loop.start === undefined} className={pill}>
            <Trans>Clear loop</Trans>
          </button>
        </div>
        {/* The whole row is the target: at least 44 px high and wide. */}
        <label className="-ml-2 flex min-h-11 min-w-11 cursor-pointer items-center gap-3 justify-self-start rounded-lg px-2 has-[:disabled]:cursor-default">
          <input type="checkbox" checked={snapping} disabled={beats.length === 0} onChange={(e) => setSnapOn(e.target.checked)} className="size-6 accent-accent" />
          <Trans>Snap to beats</Trans>
        </label>
        <p role="status" className="text-sm text-muted">
          {analysis.status === 'finding' ? (
            <Trans>Finding the beat…</Trans>
          ) : analysis.status === 'failed' ? (
            <Trans>Couldn't find the beat this time. Loops won't snap.</Trans>
          ) : beats.length === 0 ? (
            <Trans>No steady beat found, so the loop isn't snapped.</Trans>
          ) : null}
        </p>
      </section>
      <section aria-labelledby="speed-h" className="grid gap-3">
        <h2 id="speed-h" className="text-lg font-semibold">
          <Trans>Speed</Trans>
        </h2>
        <div role="group" aria-labelledby="speed-h" className="flex flex-wrap gap-2">
          {SPEEDS.map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={rate === r}
              onClick={() => {
                setRate(r);
                player.setRate(r);
              }}
              className={`${pill} aria-pressed:bg-accent aria-pressed:text-on-accent`}
            >
              {Math.round(r * 100)}%
            </button>
          ))}
        </div>
      </section>
      <section aria-labelledby="drone-h" className="grid gap-3">
        <h2 id="drone-h" className="text-lg font-semibold">
          <Trans>Drone</Trans>
        </h2>
        <p className="text-muted">
          <Trans>Hold a note under the song. When it sounds like home, at rest, you've found the tonic.</Trans>
        </p>
        <DronePicker note={home} />
      </section>
      <section aria-labelledby="key-h" className="grid gap-3">
        <h2 id="key-h" ref={keyHeading} tabIndex={-1} className="scroll-mt-4 rounded-lg text-lg font-semibold focus-visible:outline-2 focus-visible:outline-ring">
          <Trans>Find the key</Trans>
        </h2>
        <Intro {...intro(KEY_INTRO)}>
          <Trans>Find home by ear first: play the song, try notes with the drone, then pick home. Then see what the analyser thinks.</Trans>
        </Intro>
        <FindKey song={song} userId={userId} analysis={analysis} onHome={(pc) => setHome({ pc })} onVerifiedKey={setVerifiedKey} onCheck={setCheckedKey} />
      </section>
      <section aria-labelledby="notes-h" className="grid gap-3">
        <h2 id="notes-h" className="text-lg font-semibold">
          <Trans>Find notes</Trans>
        </h2>
        <FindNotes
          song={song}
          userId={userId}
          verifiedKey={verifiedKey}
          checkedKey={checkedKey}
          onFindKey={() => keyHeading.current?.focus()}
          playing={player.playing}
          onToggle={toggle}
          toggleDisabled={player.failed}
          intro={
            <Intro {...intro(NOTES_INTRO)}>
              <Trans>Loop a short phrase and slow it down. Tap degrees until one matches each note, and write the phrase down.</Trans>{' '}
              {/* T is a key: on touch, 1 plays home (and writes a 1, like any degree). */}
              <span className="pointer-fine:hidden">
                <Trans>Tap 1 to hear home; it's written down too, and Backspace removes it.</Trans>
              </span>
              <span className="hidden pointer-fine:inline">
                <Trans>Press T to hear home.</Trans>
              </span>
            </Intro>
          }
        />
      </section>
      <div className="grid gap-2 border-t border-line pt-6">
        <button type="button" onClick={() => void removeEverywhere()} className={`${pill} justify-self-start`}>
          <Trash2 aria-hidden className="size-4" />
          <Trans>Remove from your account</Trans>
        </button>
        <p className="text-sm text-muted">
          <Trans>Removes its title and verified key from your account, and the file from this device. Devices that have the file keep their own copy.</Trans>
        </p>
        {deleteFailed && (
          <p role="alert" className="text-danger">
            <Trans>Couldn't reach Tonic to remove this song from your account. Try again when you're online.</Trans>
          </p>
        )}
      </div>
    </section>
  );
}

function SongPage() {
  const { fingerprint } = Route.useParams();
  const userId = useSession().data?.user.id;
  // Kept with the fingerprint it was loaded for, so another song's page never shows this one.
  const [loaded, setLoaded] = useState<{ fp: string; song: Awaited<ReturnType<typeof getSong>> } | null>(null);
  useEffect(() => {
    if (!userId) return;
    let live = true;
    getSong(userId, fingerprint).then(
      (s) => live && setLoaded({ fp: fingerprint, song: s }),
      (err: unknown) => (console.error('song load failed', err), live && setLoaded({ fp: fingerprint, song: null })),
    );
    return () => void (live = false);
  }, [userId, fingerprint]);
  const song = loaded && loaded.fp === fingerprint ? loaded.song : undefined;

  if (song === undefined || !userId) return null;
  if (song === null) return <NotOnDevice />;
  const { file, ...meta } = song;
  return <SongView key={meta.fingerprint} song={meta} file={file} userId={userId} />;
}

function NotOnDevice() {
  const { t } = useLingui();
  useTitle(t`Not found`);
  return (
    <section className="grid min-h-[50dvh] place-content-center justify-items-center gap-4 text-center">
      <p className="text-xl font-semibold">
        <Trans>This song isn't on this device.</Trans>
      </p>
      <Link to="/song-lab" className={pill}>
        <Trans>All songs</Trans>
      </Link>
    </section>
  );
}

export const Route = createLazyRoute('/_app/song-lab/$fingerprint')({ component: SongPage });
