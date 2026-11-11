import { Trans } from '@lingui/react/macro';
import { createLazyRoute, Link } from '@tanstack/react-router';
import { cadence, degreeToMidi, MAJOR_KEYS, newSeed, createRng, tonicMidiInRange, type Degree, type NoteEvent } from '@tonic/engine';
import { Play } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { DegreeBadge } from '../components/DegreeBadge';
import { SoundGate } from '../components/SoundGate';
import { audio } from '../lib/audio';
import { findLesson } from '../practice/usePracticeSession';

const STEP = 0.6; // seconds between melody notes
const pill =
  'inline-flex h-11 items-center gap-2 rounded-full bg-raised px-5 font-medium ring-1 ring-line transition-transform duration-[var(--dur-fast)] hover:bg-line active:scale-95';

type Example = { label: string; play: 'cadence' | { degrees: Degree[] } };

/** One example's play button and badges. Sound and lights are owned by LessonPage, so only one example runs at a time. */
function ExamplePage({ label, play, lit, onPlay }: Example & { lit: Degree | null; onPlay: () => void }) {
  return (
    <div className="flex items-center gap-4 rounded-2xl bg-surface p-4 ring-1 ring-line">
      <SoundGate size="compact">
        <button type="button" onClick={onPlay} className={pill}>
          <Play aria-hidden className="size-4" />
          <Trans>Play</Trans>
        </button>
      </SoundGate>
      <p className="min-w-0 flex-1 text-sm text-muted">{label}</p>
      {play !== 'cadence' && (
        <div className="flex gap-1.5">
          {[...new Set(play.degrees)].map((d) => (
            <span key={d} className={`transition-opacity duration-[var(--dur-fast)] ${lit === d ? '' : lit ? 'opacity-40' : 'opacity-90'}`}>
              <DegreeBadge degree={Number(d) as 1} size="md" />
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/** Plays a cadence (then the melody, if any) in a random key; `onLit` follows the sounding degree. */
function playExample(play: Example['play'], onLit: (d: Degree | null) => void) {
  const key = createRng(newSeed()).pick(MAJOR_KEYS);
  const tonic = tonicMidiInRange(key, 48, 76);
  const ctx = cadence(key, tonic);
  const end = Math.max(...ctx.map((e) => e.time + e.duration));
  const degrees = play === 'cadence' ? [] : play.degrees;
  const melody: NoteEvent[] = degrees.map((d, i) => ({
    midi: degreeToMidi(key, d, tonic),
    time: end + 0.5 + i * STEP,
    duration: STEP * 0.9,
    velocity: 0.8,
  }));
  const { startsAt } = audio.play([...ctx, ...melody], 'piano');
  const at = (t: number) => (startsAt + t - audio.currentTime()) * 1000;
  return melody.flatMap((e, i) => [setTimeout(() => onLit(degrees[i]!), at(e.time)), setTimeout(() => onLit(null), at(e.time + e.duration))]);
}

function LessonPage({ lessonId }: { lessonId: string }) {
  const lesson = findLesson(lessonId);
  const [playing, setPlaying] = useState<{ page: number; lit: Degree | null } | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const stop = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    audio.stopAll();
    setPlaying(null);
  };
  // Leaving the page (or switching lesson) silences it and drops its timers.
  useEffect(() => stop, [lessonId]);
  const start = (page: number, play: Example['play']) => {
    stop();
    timers.current = playExample(play, (lit) => setPlaying({ page, lit }));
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
    <article className="pt-6 lg:pt-0">
      <Link to="/learn" className="text-sm font-medium text-muted hover:text-fg">
        <Trans>Back to Learn</Trans>
      </Link>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight text-balance">{lesson.title}</h1>
      <div className="mt-8 grid gap-6">
        {lesson.pages.map((p, i) =>
          p.type === 'text' ? (
            <div key={i} className="grid gap-3 text-lg leading-relaxed text-balance">
              {p.paragraphs.map((t, j) => (
                <p key={j}>{t}</p>
              ))}
            </div>
          ) : (
            <ExamplePage key={`${lessonId}.${i}`} label={p.label} play={p.play as Example['play']} lit={playing?.page === i ? playing.lit : null} onPlay={() => start(i, p.play as Example['play'])} />
          ),
        )}
      </div>
      <Link
        to="/practice/$lessonId"
        params={{ lessonId }}
        className="mt-10 inline-flex h-14 items-center rounded-full bg-accent px-8 text-lg font-semibold text-on-accent transition-transform duration-[var(--dur-fast)] active:scale-[0.98]"
      >
        <Trans>Start practice</Trans>
      </Link>
    </article>
  );
}

export const Route = createLazyRoute('/_app/learn/$lessonId')({
  component: () => <LessonPage lessonId={Route.useParams().lessonId} />,
});
