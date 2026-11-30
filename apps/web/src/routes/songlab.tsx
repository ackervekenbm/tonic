// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { Trans, useLingui } from '@lingui/react/macro';
import { createLazyRoute, Link, useNavigate } from '@tanstack/react-router';
import { FolderOpen, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { formatTime } from '../components/Waveform';
import { useSession } from '../lib/auth';
import { decodeSong, MAX_BYTES, peaks, SongError, type SongErrorCode } from '../songs/decode';
import { fingerprint } from '../songs/fingerprint';
import { deleteSong, getSong, isDirty, listRemote, listSongs, putSong, TITLE_MAX, type RemoteSong, type SongMeta } from '../songs/store';
import { removeFromAccount, pushSong, syncSongs } from '../sync/songs';
import { useTitle } from '../lib/title';

const pill =
  'inline-flex h-11 items-center gap-2 rounded-full bg-raised px-5 font-medium ring-1 ring-line transition-transform duration-[var(--dur-fast)] hover:bg-line active:scale-95';

type Problem = SongErrorCode | 'no-space' | 'delete-failed' | 'forget-failed';

function SongLab() {
  const { t } = useLingui();
  useTitle(t`Song lab`);
  const navigate = useNavigate();
  const userId = useSession().data?.user.id;
  const [songs, setSongs] = useState<SongMeta[]>([]);
  const [elsewhere, setElsewhere] = useState<RemoteSong[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Problem | null>(null);
  const alive = useRef(true); // a song still opening when the page is left is dropped, not stored
  useEffect(() => {
    alive.current = true; // again after a StrictMode remount
    return () => void (alive.current = false);
  }, []);
  const list = useRef<HTMLUListElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  // After a delete: the next row's link, else "Open a song", once the list no longer has the deleted song
  // (a sync's reload, read before the delete, can land first).
  const focusAt = useRef<{ index: number; gone: string } | null>(null);
  const reload = useCallback(async () => {
    if (!userId) return;
    const [here, there] = await Promise.all([listSongs(userId), listRemote(userId)]);
    if (!alive.current) return;
    setSongs(here);
    setElsewhere(there);
  }, [userId]);
  useEffect(() => {
    if (!userId) return;
    const failed = (err: unknown) => console.error('song list failed', err);
    // Offline or signed out, the list stays as this device last knew it; changes are pushed next time.
    void reload()
      .then(() => syncSongs(userId))
      .then(reload)
      .catch(failed);
  }, [reload, userId]);
  useEffect(() => {
    if (focusAt.current === null || songs.some((s) => s.fingerprint === focusAt.current!.gone)) return;
    (list.current?.querySelectorAll('a')[focusAt.current.index] ?? picker.current)?.focus();
    focusAt.current = null;
  }, [songs]);

  const messages: Record<Problem, string> = {
    'too-big': t`This file is too big: up to 50 MB`,
    'too-long': t`This file is too long: songs up to 10 minutes`,
    unreadable: t`Couldn't read this file. Try an MP3, M4A, WAV or FLAC.`,
    'no-space': t`Not enough space on this device for this song.`,
    'delete-failed': t`Couldn't delete this song. Try again.`,
    'forget-failed': t`Couldn't reach Tonic to forget this song. Try again when you're online.`,
  };

  async function open(file: File) {
    if (!userId) return;
    setBusy(true);
    setError(null);
    try {
      if (file.size > MAX_BYTES) throw new SongError('too-big'); // before anything reads the file
      const fp = await fingerprint(file);
      // A file already here keeps its record; nothing is stored unless it decodes.
      if (!(await getSong(userId, fp))) {
        const { samples, durationSec } = await decodeSong(file);
        if (!alive.current) return;
        const title = (file.name.replace(/\.[^.]+$/, '').trim() || file.name).slice(0, TITLE_MAX);
        await putSong(userId, { fingerprint: fp, title, addedAt: Date.now(), durationSec, peaks: peaks(samples) }, file);
        void pushSong(userId, fp)
          .then(reload)
          .catch((err: unknown) => console.error('song sync failed', err));
      }
      // Straight to the song, new or already here.
      if (alive.current) void navigate({ to: '/song-lab/$fingerprint', params: { fingerprint: fp } });
    } catch (err) {
      if (!alive.current) return;
      const full = err instanceof DOMException && err.name === 'QuotaExceededError';
      if (!(err instanceof SongError) && !full) console.error('opening a song failed', err);
      setError(err instanceof SongError ? err.code : full ? 'no-space' : 'unreadable');
    } finally {
      if (alive.current) setBusy(false);
    }
  }

  async function remove(song: SongMeta, index: number) {
    if (!userId || !window.confirm(t`Delete ${song.title} from this device?`)) return;
    setError(null);
    try {
      // A change not yet sent would be lost with the record: try once, delete either way.
      if (isDirty(song)) await pushSong(userId, song.fingerprint).catch(() => {});
      await deleteSong(userId, song.fingerprint);
      focusAt.current = { index, gone: song.fingerprint };
      await reload();
    } catch (err) {
      console.error('deleting a song failed', err);
      setError('delete-failed');
    }
  }

  async function forget(song: RemoteSong) {
    if (!userId || !window.confirm(t`Remove ${song.title}'s title and verified key from your account? Devices that have the file keep their own copy.`)) return;
    setError(null);
    try {
      await removeFromAccount(userId, song.fingerprint);
      await reload();
    } catch (err) {
      console.error('forgetting a song failed', err);
      setError('forget-failed');
    }
  }

  return (
    <section className="mx-auto grid max-w-2xl gap-6 pt-6 lg:pt-0">
      <header className="grid gap-2">
        <h1 className="text-4xl font-semibold tracking-tight">
          <Trans>Song lab</Trans>
        </h1>
        <p className="text-muted">
          <Trans>Open a song you own. The audio stays on this device: only its title and a verified key sync to your other devices.</Trans>
        </p>
      </header>
      <div className="flex flex-wrap items-center gap-4">
        <label className={`${pill} cursor-pointer focus-within:outline-2 focus-within:outline-ring ${busy ? 'pointer-events-none opacity-60' : ''}`}>
          <FolderOpen aria-hidden className="size-4" />
          <Trans>Open a song</Trans>
          <input
            ref={picker}
            type="file"
            accept="audio/*,.mp3,.m4a,.aac,.wav,.flac,.ogg,.opus"
            disabled={busy}
            className="sr-only"
            onChange={(e) => {
              const file = e.currentTarget.files?.[0];
              e.currentTarget.value = ''; // the same file can be chosen again
              if (file) void open(file);
            }}
          />
        </label>
        <p className="text-sm text-muted">
          <Trans>MP3, M4A, WAV or FLAC, up to 50 MB and 10 minutes.</Trans>
        </p>
        <p role="status" className="text-sm text-muted">
          {busy && <Trans>Reading the song…</Trans>}
        </p>
      </div>
      {error && (
        <p role="alert" className="text-danger">
          {messages[error]}
        </p>
      )}
      {songs.length > 0 && (
        <ul ref={list} className="grid gap-2">
          {songs.map((song, i) => (
            <li key={song.fingerprint} className="flex items-center gap-3 rounded-2xl bg-surface p-3 pl-5 ring-1 ring-line">
              <Link
                to="/song-lab/$fingerprint"
                params={{ fingerprint: song.fingerprint }}
                className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-ring"
              >
                <span className="truncate font-medium">{song.title}</span>
                <span className="shrink-0 text-sm text-muted tabular-nums">{formatTime(song.durationSec)}</span>
                {/* Not the key itself: it would give the answer away before an auto-graded Check. */}
                {song.verifiedKey && (
                  <span className="shrink-0 rounded-full bg-raised px-2 py-0.5 text-xs text-muted ring-1 ring-line">
                    <Trans>Key verified</Trans>
                  </span>
                )}
              </Link>
              <button
                type="button"
                onClick={() => void remove(song, i)}
                aria-label={t`Delete ${song.title}`}
                className="grid size-11 place-items-center rounded-full text-muted hover:bg-raised hover:text-fg focus-visible:outline-2 focus-visible:outline-ring"
              >
                <Trash2 aria-hidden className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {elsewhere.length > 0 && (
        <ul aria-label={t`Saved in your account`} className="grid gap-2">
          {elsewhere.map((song) => (
            <li key={song.fingerprint} className="flex items-center gap-3 rounded-2xl border border-dashed border-line p-3 pl-5">
              <div className="grid min-w-0 flex-1 gap-1">
                <p className="flex items-baseline gap-3">
                  <span className="truncate font-medium">{song.title}</span>
                  {song.verifiedKey && (
                    <span className="shrink-0 rounded-full bg-raised px-2 py-0.5 text-xs text-muted ring-1 ring-line">
                      <Trans>Key verified</Trans>
                    </span>
                  )}
                </p>
                <p className="text-sm text-muted">
                  <Trans>Saved in your account: open the file here to use it</Trans>
                </p>
              </div>
              <button
                type="button"
                onClick={() => void forget(song)}
                aria-label={t`Forget this song: ${song.title}`}
                className="h-11 shrink-0 rounded-full px-4 text-sm text-muted hover:bg-raised hover:text-fg focus-visible:outline-2 focus-visible:outline-ring">
                <Trans>Forget this song</Trans>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export const Route = createLazyRoute('/_app/song-lab')({ component: SongLab });
