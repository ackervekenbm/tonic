import { Trans, useLingui } from '@lingui/react/macro';
import { createLazyRoute, Link } from '@tanstack/react-router';
import { FolderOpen, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { formatTime } from '../components/Waveform';
import { useSession } from '../lib/auth';
import { decodeSong, peaks, SongError, type SongErrorCode } from '../songs/decode';
import { fingerprint } from '../songs/fingerprint';
import { deleteSong, listSongs, putSong, TITLE_MAX, type SongMeta } from '../songs/store';

const pill =
  'inline-flex h-11 items-center gap-2 rounded-full bg-raised px-5 font-medium ring-1 ring-line transition-transform duration-[var(--dur-fast)] hover:bg-line active:scale-95';

function SongLab() {
  const { t } = useLingui();
  const userId = useSession().data?.user.id;
  const [songs, setSongs] = useState<SongMeta[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SongErrorCode | null>(null);
  const reload = useCallback(async () => {
    if (userId) setSongs(await listSongs(userId));
  }, [userId]);
  useEffect(() => void reload().catch((err: unknown) => console.error('song list failed', err)), [reload]);

  const messages: Record<SongErrorCode, string> = {
    'too-big': t`This file is too big: up to 50 MB`,
    'too-long': t`This file is too long: songs up to 10 minutes`,
    unreadable: t`Couldn't read this file. Try an MP3, M4A, WAV or FLAC.`,
  };

  async function open(file: File) {
    if (!userId) return;
    setBusy(true);
    setError(null);
    try {
      // Decoding first also checks the size before anything reads the file; nothing is stored unless it decodes.
      const { samples, durationSec } = await decodeSong(file);
      const fp = await fingerprint(file);
      const title = (file.name.replace(/\.[^.]+$/, '').trim() || file.name).slice(0, TITLE_MAX);
      await putSong(userId, { fingerprint: fp, title, addedAt: Date.now(), durationSec, peaks: peaks(samples) }, file);
      await reload();
    } catch (err) {
      if (!(err instanceof SongError)) console.error('opening a song failed', err);
      setError(err instanceof SongError ? err.code : 'unreadable');
    } finally {
      setBusy(false);
    }
  }

  async function remove(song: SongMeta) {
    if (!userId || !window.confirm(t`Delete ${song.title} from this device?`)) return;
    await deleteSong(userId, song.fingerprint);
    await reload();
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
        {busy && (
          <p role="status" className="text-sm text-muted">
            <Trans>Reading the song…</Trans>
          </p>
        )}
      </div>
      {error && (
        <p role="alert" className="text-danger">
          {messages[error]}
        </p>
      )}
      {songs.length > 0 && (
        <ul className="grid gap-2">
          {songs.map((song) => (
            <li key={song.fingerprint} className="flex items-center gap-3 rounded-2xl bg-surface p-3 pl-5 ring-1 ring-line">
              <Link
                to="/song-lab/$fingerprint"
                params={{ fingerprint: song.fingerprint }}
                className="flex min-w-0 flex-1 items-baseline gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-ring"
              >
                <span className="truncate font-medium">{song.title}</span>
                <span className="shrink-0 text-sm text-muted tabular-nums">{formatTime(song.durationSec)}</span>
              </Link>
              <button
                type="button"
                onClick={() => void remove(song)}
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
