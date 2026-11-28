import { Trans, useLingui } from '@lingui/react/macro';
import { createLazyRoute, Link } from '@tanstack/react-router';
import { ArrowLeft, Pause, Play } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { SoundGate } from '../components/SoundGate';
import { formatTime, Waveform } from '../components/Waveform';
import { useAudioState } from '../lib/audio';
import { useSession } from '../lib/auth';
import { getSong, renameSong, TITLE_MAX, type SongMeta } from '../songs/store';
import { useSongPlayer } from '../songs/useSongPlayer';

const isControl = (t: EventTarget | null) => t instanceof HTMLElement && !!t.closest('button, a, input, select, textarea');
const pill =
  'inline-flex h-11 items-center gap-2 rounded-full bg-raised px-5 font-medium ring-1 ring-line transition-transform duration-[var(--dur-fast)] hover:bg-line active:scale-95 disabled:opacity-60';

function SongView({ song, file, userId }: { song: SongMeta; file: Blob; userId: string }) {
  const { t } = useLingui();
  const player = useSongPlayer(file);
  const sound = useAudioState();
  const [title, setTitle] = useState(song.title);
  const saved = useRef(song.title);
  const typed = useRef(song.title);
  typed.current = title;

  // Space plays and pauses; on a focused link, button or field it keeps its own meaning.
  const { toggle } = player;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.code !== 'Space' && e.key !== ' ') || isControl(e.target)) return;
      e.preventDefault();
      if (!e.repeat && sound === 'ready') toggle();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggle, sound]);

  // Saves on blur, Enter and leaving the page; an emptied title goes back to the last one.
  const save = useCallback(() => {
    const next = typed.current.trim();
    if (!next || next === saved.current) return false;
    saved.current = next;
    renameSong(userId, song.fingerprint, next).catch((err: unknown) => console.error('rename failed', err));
    return true;
  }, [userId, song.fingerprint]);
  useEffect(() => () => void save(), [save]);
  const saveTitle = () => {
    save();
    setTitle(saved.current);
  };

  return (
    <section className="mx-auto grid max-w-2xl gap-6">
      <Link to="/song-lab" className="inline-flex items-center gap-2 justify-self-start text-sm text-muted hover:text-fg">
        <ArrowLeft aria-hidden className="size-4" />
        <Trans>All songs</Trans>
      </Link>
      <input
        aria-label={t`Title`}
        value={title}
        maxLength={TITLE_MAX}
        onChange={(e) => setTitle(e.target.value)}
        onBlur={saveTitle}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        className="w-full rounded-lg bg-transparent text-3xl font-semibold tracking-tight focus-visible:outline-2 focus-visible:outline-ring"
      />
      <Waveform peaks={song.peaks} durationSec={song.durationSec} position={player.position} onSeek={player.seek} />
      <div className="flex items-center gap-4">
        <SoundGate size="compact">
          <button type="button" onClick={toggle} disabled={player.failed} className={pill}>
            {player.playing ? <Pause aria-hidden className="size-4" /> : <Play aria-hidden className="size-4" />}
            {player.playing ? <Trans>Pause</Trans> : <Trans>Play</Trans>}
          </button>
        </SoundGate>
        <p className="text-muted tabular-nums">
          {formatTime(player.position)} / {formatTime(song.durationSec)}
        </p>
      </div>
      {player.failed && (
        <p role="alert" className="text-danger">
          <Trans>Couldn't read this file. Try an MP3, M4A, WAV or FLAC.</Trans>
        </p>
      )}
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
  if (song === null)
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
  const { file, ...meta } = song;
  return <SongView key={meta.fingerprint} song={meta} file={file} userId={userId} />;
}

export const Route = createLazyRoute('/_app/song-lab/$fingerprint')({ component: SongPage });
