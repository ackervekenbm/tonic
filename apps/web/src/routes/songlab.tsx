import { Trans, useLingui } from '@lingui/react/macro';
import { createLazyRoute, Link } from '@tanstack/react-router';
import { FolderOpen, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { formatTime } from '../components/Waveform';
import { useSession } from '../lib/auth';
import { decodeSong, MAX_BYTES, peaks, SongError, type SongErrorCode } from '../songs/decode';
import { useKeyName } from '../songs/FindKey';
import { fingerprint } from '../songs/fingerprint';
import { parseKey } from '../songs/songAttempt';
import { deleteSong, getSong, listSongs, putSong, TITLE_MAX, type SongMeta } from '../songs/store';

const pill =
  'inline-flex h-11 items-center gap-2 rounded-full bg-raised px-5 font-medium ring-1 ring-line transition-transform duration-[var(--dur-fast)] hover:bg-line active:scale-95';

type Problem = SongErrorCode | 'no-space' | 'delete-failed';

function SongLab() {
  const { t } = useLingui();
  const keyName = useKeyName();
  const verified = (s: SongMeta) => (s.verifiedKey ? parseKey(s.verifiedKey) : null);
  const userId = useSession().data?.user.id;
  const [songs, setSongs] = useState<SongMeta[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Problem | null>(null);
  const alive = useRef(true); // a song still opening when the page is left is dropped, not stored
  useEffect(() => {
    alive.current = true; // again after a StrictMode remount
    return () => void (alive.current = false);
  }, []);
  const list = useRef<HTMLUListElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const focusAt = useRef<number | null>(null); // after a delete: the next row's link, else "Open a song"
  const reload = useCallback(async () => {
    if (userId) setSongs(await listSongs(userId));
  }, [userId]);
  useEffect(() => void reload().catch((err: unknown) => console.error('song list failed', err)), [reload]);
  useEffect(() => {
    if (focusAt.current === null) return;
    (list.current?.querySelectorAll('a')[focusAt.current] ?? picker.current)?.focus();
    focusAt.current = null;
  }, [songs]);

  const messages: Record<Problem, string> = {
    'too-big': t`This file is too big: up to 50 MB`,
    'too-long': t`This file is too long: songs up to 10 minutes`,
    unreadable: t`Couldn't read this file. Try an MP3, M4A, WAV or FLAC.`,
    'no-space': t`Not enough space on this device for this song.`,
    'delete-failed': t`Couldn't delete this song. Try again.`,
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
      }
      if (alive.current) await reload();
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
      await deleteSong(userId, song.fingerprint);
      focusAt.current = index;
      await reload();
    } catch (err) {
      console.error('deleting a song failed', err);
      setError('delete-failed');
    }
  }

  return (
    <section className="mx-auto grid max-w-2xl gap-6">
      <header className="grid gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">
          <Trans>Song lab</Trans>
        </h1>
        <p className="text-muted">
          <Trans>Open a song you own. It stays on this device: nothing is uploaded.</Trans>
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
                className="flex min-w-0 flex-1 items-baseline gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-ring"
              >
                <span className="truncate font-medium">{song.title}</span>
                <span className="shrink-0 text-sm text-muted tabular-nums">{formatTime(song.durationSec)}</span>
                {verified(song) && (
                  <span className="shrink-0 rounded-full bg-raised px-2 py-0.5 text-xs text-muted ring-1 ring-line">
                    <Trans>Verified: {keyName(verified(song)!)}</Trans>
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
    </section>
  );
}

export const Route = createLazyRoute('/_app/song-lab')({ component: SongLab });
