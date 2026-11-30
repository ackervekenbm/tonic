// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { Trans, useLingui } from '@lingui/react/macro';
import { keyRelation, type KeyGuess, type PitchClass } from '@tonic/engine';
import { Check } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Keyboard } from '../components/Keyboard';
import { useAttemptLog } from '../components/Shell';
import { formatTime } from '../components/Waveform';
import { getNotation } from '../lib/notation';
import { seenLessons } from '../progress/seen';
import { content } from '../practice/usePracticeSession';
import { foldModes, gradeSong, keyString, parseKey, songAttempt, spell, type AnswerMode, type SongKey } from './songAttempt';
import { pushSong } from '../sync/songs';
import { updateSong, type SongMeta } from './store';
import type { Analysis } from './useAnalysis';

const FROM = 60; // C4: an octave apart from the drone's keyboard
const SECOND_MIN = 0.15; // a runner-up less likely than this isn't worth naming
const MODES_COURSE = content.courses.find((c) => c.id === 'minor-modes')!.title;
const SYLLABLE: Record<string, string> = { C: 'do', D: 're', E: 'mi', F: 'fa', G: 'sol', A: 'la', B: 'si' };
const pill =
  'inline-flex h-11 items-center gap-2 rounded-full bg-raised px-5 font-medium ring-1 ring-line transition-transform duration-[var(--dur-fast)] hover:bg-line active:scale-95 disabled:opacity-60 aria-pressed:bg-accent aria-pressed:text-on-accent aria-pressed:disabled:opacity-100';

/** "A minor", "re♭ major": the key's usual spelling in the notation setting. */
export function useKeyName() {
  const { t } = useLingui();
  const modes = { major: t`major`, minor: t`minor`, mixolydian: t`Mixolydian`, dorian: t`Dorian` };
  return (k: SongKey) => {
    const s = spell(k.tonic, k.mode);
    const name = getNotation() === 'letter' ? s : SYLLABLE[s[0]!]! + s.slice(1);
    return `${name.replace('#', '♯').replace('b', '♭')} ${modes[k.mode]}`;
  };
}

/**
 * "Find the key": the learner names home and the mode first; the analyser's opinion (found meanwhile in the worker)
 * appears only after Check. Graded against the song's verified key when there is one, else self-graded.
 */
export function FindKey({
  song,
  userId,
  analysis,
  onHome,
  onVerifiedKey,
  onCheck,
}: {
  song: SongMeta;
  userId: string;
  analysis: Analysis;
  onHome: (pc: PitchClass) => void;
  onVerifiedKey?: (k: string | null) => void;
  /** The answer just checked (Not sure as major), before it is graded or logged. */
  onCheck?: (k: SongKey) => void;
}) {
  const { t } = useLingui();
  const log = useAttemptLog();
  const keyName = useKeyName();
  const [tonic, setTonic] = useState<PitchClass | null>(null);
  const [mode, setMode] = useState<AnswerMode | null>(null);
  const [checked, setChecked] = useState<{ tonic: PitchClass; mode: AnswerMode } | null>(null);
  const [logged, setLogged] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [verifiedKey, setVerifiedKey] = useState(song.verifiedKey ?? null);
  const shownAt = useRef(Date.now());
  const reveal = useRef<HTMLDivElement>(null);
  const homeGroup = useRef<HTMLDivElement>(null);
  const verified = verifiedKey ? parseKey(verifiedKey) : null;
  // The modal answers wait until the learner has met the modes (Which mode? seen, or any mode.modal answer), or the song is modal.
  const [knowsModes, setKnowsModes] = useState(() => seenLessons(userId).has('modes-which'));
  useEffect(() => {
    let live = true;
    log.all().then(
      (all) => live && all.some((a) => a.skillIds.includes('mode.modal')) && setKnowsModes(true),
      (err: unknown) => console.error('attempts unavailable', err),
    );
    return () => {
      live = false;
    };
  }, [log]);
  const showModal = knowsModes || verified?.mode === 'mixolydian' || verified?.mode === 'dorian';
  // Nor does the analyser name a mode before then: a Dorian song reads as minor, a Mixolydian one as major.
  const opinion = showModal || !analysis.key ? analysis : { ...analysis, key: foldModes(analysis.key) };

  const record = (a: { tonic: PitchClass; mode: AnswerMode }, grade: Parameters<typeof songAttempt>[0]['grade']) => {
    setLogged(true);
    const attempt = songAttempt({ fingerprint: song.fingerprint, ...a, verifiedKey: verified ? verifiedKey : null, grade, latencyMs: Date.now() - shownAt.current });
    log.add(attempt).catch((err: unknown) => {
      console.error('attempt not saved', err);
      setSaveFailed(true);
    });
  };
  const check = () => {
    if (tonic === null || mode === null) return;
    const a = { tonic, mode };
    setChecked(a);
    onCheck?.({ tonic, mode: mode === '?' ? 'major' : mode });
    if (verified) record(a, { correct: gradeSong(tonic, mode, verified) });
  };
  // Focused once its text is in, so focusing scrolls the whole card into view (clear of the tab bar: scroll-mb).
  useEffect(() => {
    if (checked) reveal.current?.focus();
  }, [checked]);
  const again = () => {
    setChecked(null);
    setLogged(false);
    setTonic(null);
    setMode(null);
    shownAt.current = Date.now();
    homeGroup.current?.focus();
  };
  const setVerified = (k: string | null) => {
    setVerifiedKey(k);
    onVerifiedKey?.(k);
    updateSong(userId, song.fingerprint, { verifiedKey: k })
      .then(() => pushSong(userId, song.fingerprint))
      .catch((err: unknown) => console.error('saving the verified key failed', err));
  };

  const modes: [AnswerMode, string][] = [
    ['major', t`Major`],
    ['minor', t`Minor`],
    ...(showModal ? ([['mixolydian', t`Mixolydian`], ['dorian', t`Dorian`]] as [AnswerMode, string][]) : []),
    ['?', t`Not sure`],
  ];
  return (
    <div className="grid gap-4">
      <div ref={homeGroup} tabIndex={-1} role="group" aria-labelledby="home-h" className="grid gap-2 rounded-lg focus-visible:outline-2 focus-visible:outline-ring">
        <h3 id="home-h" className="font-semibold">
          <Trans>Where's home?</Trans>
        </h3>
        <Keyboard
          from={FROM}
          to={FROM + 11}
          labels="names"
          label={t`Home`}
          playOnPress
          lit={tonic === null ? [] : [FROM + tonic]}
          onKey={(m) => {
            const pc = (m % 12) as PitchClass;
            onHome(pc);
            if (!checked) setTonic(pc);
          }}
        />
      </div>
      <div className="grid gap-2">
        <h3 id="mode-h" className="font-semibold">
          {showModal ? <Trans>Which mode?</Trans> : <Trans>Major or minor?</Trans>}
        </h3>
        <div role="group" aria-labelledby="mode-h" className="flex flex-wrap gap-2">
          {modes.map(([m, label]) => (
            // Locked after Check: the pick stays in full accent, with a tick.
            <button key={m} type="button" aria-pressed={mode === m} disabled={!!checked} onClick={() => setMode(m)} className={pill}>
              {checked && mode === m && <Check aria-hidden className="size-4" strokeWidth={3} />}
              {label}
            </button>
          ))}
        </div>
        {!showModal && (
          <p className="text-sm text-muted">
            <Trans>Some songs use other modes, like Mixolydian or Dorian. They come later, in {MODES_COURSE}.</Trans>
          </p>
        )}
      </div>
      {!checked && (
        <button type="button" onClick={check} disabled={tonic === null || mode === null} className={`${pill} justify-self-start`}>
          <Trans>Check</Trans>
        </button>
      )}
      {/* Always mounted, so the reveal (or "Still listening…") is announced when its text changes; focused at Check. */}
      <div
        ref={reveal}
        tabIndex={-1}
        className={checked ? 'grid scroll-mb-[calc(var(--tabbar-h)+var(--safe-bottom)+1rem)] gap-3 rounded-2xl bg-surface p-4 ring-1 ring-line focus-visible:outline-2 focus-visible:outline-ring lg:scroll-mb-4' : ''}
      >
        <div role="status" className="grid gap-1">
          {checked && verified && <VerifiedResult answer={checked} verified={verified} keyName={keyName} />}
          {checked && <OpinionLine analysis={opinion} keyName={keyName} />}
        </div>
        {checked && (
          <>
            <OpinionDetail analysis={opinion} durationSec={song.durationSec} keyName={keyName} />
            {!verified && !logged && analysis.keyStatus !== 'finding' && (
              <div className="grid gap-2">
                <p>
                  <Trans>Compare with the drone: does your home feel like rest?</Trans>
                </p>
                <div role="group" aria-label={t`How did you do?`} className="flex flex-wrap gap-2">
                  <button type="button" className={pill} onClick={() => record(checked, { selfGrade: 'nailed' })}>
                    <Trans>Nailed it</Trans>
                  </button>
                  <button type="button" className={pill} onClick={() => record(checked, { selfGrade: 'close' })}>
                    <Trans>Close</Trans>
                  </button>
                  <button type="button" className={pill} onClick={() => record(checked, { selfGrade: 'missed' })}>
                    <Trans>Missed</Trans>
                  </button>
                </div>
              </div>
            )}
            {saveFailed && (
              <p role="alert" className="text-danger">
                <Trans>Couldn't save this answer on this device.</Trans>
              </p>
            )}
            {/* A verified key is only replaced by clearing it first. */}
            {logged && !verified && checked.mode !== '?' && (
              <div className="grid gap-1">
                <button type="button" className={`${pill} justify-self-start`} onClick={() => setVerified(keyString(checked.tonic, checked.mode))}>
                  <Trans>Mark {keyName({ tonic: checked.tonic, mode: checked.mode })} as verified</Trans>
                </button>
                <p className="text-sm text-muted">
                  <Trans>Only once you've checked it against a source you trust, like sheet music.</Trans>
                </p>
              </div>
            )}
            {verified && (
              <button type="button" className={`${pill} justify-self-start`} onClick={() => setVerified(null)}>
                <Trans>Clear verified key</Trans>
              </button>
            )}
            {logged && (
              <button type="button" className={`${pill} justify-self-start`} onClick={again}>
                <Trans>Try again</Trans>
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function VerifiedResult({ answer, verified, keyName }: { answer: { tonic: PitchClass; mode: AnswerMode }; verified: SongKey; keyName: (k: SongKey) => string }) {
  const { t } = useLingui();
  const name = keyName(verified);
  const right = gradeSong(answer.tonic, answer.mode, verified);
  return (
    <div className="grid gap-1">
      <p className="font-semibold">
        <Trans>You marked this song as {name}.</Trans>
      </p>
      <p>
        {right ? (
          <Trans>Right: that's home.</Trans>
        ) : answer.tonic !== verified.tonic ? (
          <Trans>Not quite: this song is in {name}.</Trans>
        ) : verified.mode === 'mixolydian' ? (
          <Trans>Home is right; the mode is Mixolydian: major with a ♭7.</Trans>
        ) : verified.mode === 'dorian' ? (
          <Trans>Home is right; the mode is Dorian: minor with a bright 6.</Trans>
        ) : (
          <Trans>Home is right; the mode is {verified.mode === 'major' ? t`major` : t`minor`}.</Trans>
        )}
      </p>
    </div>
  );
}

/** The analyser's opinion in plain words, or that it is still listening. */
function OpinionLine({ analysis, keyName }: { analysis: Analysis; keyName: (k: SongKey) => string }) {
  const k = analysis.key;
  if (analysis.keyStatus === 'finding')
    return (
      <p>
        <Trans>Still listening to the song…</Trans>
      </p>
    );
  if (!k)
    return (
      <p>
        <Trans>Couldn't find the key this time. Trust your ear here.</Trans>
      </p>
    );
  const [first, second] = k.candidates as [KeyGuess, KeyGuess | undefined];
  const likely = keyName(first);
  const other = second && keyName(second);
  // A relative or parallel runner-up is named as such, in the lessons' words (same notes or same home).
  const relation = second && `${keyRelation(first, second)}-${second.mode}`;
  return (
    <p className="text-lg">
      {!k.clear ? (
        <Trans>No clear key: trust your ear here</Trans>
      ) : second && second.confidence >= SECOND_MIN ? (
        relation === 'relative-major' ? (
          <Trans>Likely {likely}; could be {other}, its relative major: same notes, different home.</Trans>
        ) : relation === 'relative-minor' ? (
          <Trans>Likely {likely}; could be {other}, its relative minor: same notes, different home.</Trans>
        ) : relation === 'parallel-major' ? (
          <Trans>Likely {likely}; could be {other}, its parallel major: same home, different notes.</Trans>
        ) : relation === 'parallel-minor' ? (
          <Trans>Likely {likely}; could be {other}, its parallel minor: same home, different notes.</Trans>
        ) : (
          <Trans>
            Likely {likely}; could be {other}
          </Trans>
        )
      ) : (
        <Trans>Likely {likely}</Trans>
      )}
    </p>
  );
}

/** The worker's progress (indeterminate until it first reports), then the key timeline. */
function OpinionDetail({ analysis, durationSec, keyName }: { analysis: Analysis; durationSec: number; keyName: (k: SongKey) => string }) {
  const { t } = useLingui();
  const p = analysis.progress;
  if (analysis.keyStatus === 'finding')
    return (
      <div
        role="progressbar"
        aria-label={t`Listening`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={p === null ? undefined : Math.round(p * 100)}
        className="h-1.5 overflow-hidden rounded-full bg-raised"
      >
        <div
          className={`h-full origin-left rounded-full bg-accent transition-transform duration-200 ${p === null ? 'animate-pulse opacity-50' : ''}`}
          style={{ transform: `scaleX(${p ?? 1})` }}
        />
      </div>
    );
  const k = analysis.key;
  if (!k?.clear || k.timeline.length === 0) return null;
  const segs = k.timeline;
  const total = durationSec || segs.at(-1)!.end || 1;
  return (
    <>
      {/* One accent for every key: degree colours mean degrees, not keys. The list below says the same in words. */}
      <div aria-hidden className="flex h-8 gap-px overflow-hidden rounded-lg">
        {segs.map((s) => (
          <div key={s.start} className="truncate bg-accent/25 px-1 text-xs leading-8 ring-1 ring-accent/40" style={{ width: `${((s.end - s.start) / total) * 100}%` }}>
            {keyName(s)}
          </div>
        ))}
      </div>
      <p className="text-sm text-muted">{segs.map((s) => `${formatTime(s.start)}–${formatTime(s.end)} ${keyName(s)}`).join(', ')}</p>
    </>
  );
}
