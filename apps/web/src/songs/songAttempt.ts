// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { contentVersion } from '@tonic/content';
import type { AnalyserMode, KeyAnalysis, PitchClass } from '@tonic/engine';
import type { AttemptRecord } from '@tonic/shared';
import { v7 } from 'uuid';
import { content } from '../practice/usePracticeSession';

/**
 * A "Find the key" answer on a song page, logged like a practice attempt. Its skill `song.tonic` (theory: never due)
 * is in the content so mastery counts it; it has no template or exercise kind, as no lesson, review or test-out asks it.
 */
export const SONG_TEMPLATE = 'song-find-key';
export const SONG_SKILL = 'song.tonic';
const GENERATOR_VERSION = 1;
const version = contentVersion(content);

export type AnswerMode = AnalyserMode | '?';
export type SongKey = { tonic: PitchClass; mode: AnalyserMode };

// Key spellings: minor-like keys take the minor key's usual name (C# minor, not Db minor).
const MAJOR_SPELL = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const MINOR_SPELL = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];
const minorLike = (mode: string) => mode === 'minor' || mode === 'dorian';
export const spell = (tonic: number, mode: string) => (minorLike(mode) ? MINOR_SPELL : MAJOR_SPELL)[tonic]!;

/** `A:minor`; Not sure is `A:?`. Also the format of a song's `verifiedKey`. */
export const keyString = (tonic: PitchClass, mode: AnalyserMode | '?') => `${spell(tonic, mode)}:${mode}`;

export function parseKey(s: string): SongKey | null {
  const [name, mode] = s.split(':');
  const tonic = Math.max(MAJOR_SPELL.indexOf(name!), MINOR_SPELL.indexOf(name!));
  return tonic >= 0 && ['major', 'minor', 'mixolydian', 'dorian'].includes(mode!) ? { tonic: tonic as PitchClass, mode: mode as AnalyserMode } : null;
}

/** Against a verified key: home must match, and the mode too (exactly: Mixolydian is not major) unless the learner said Not sure. */
export const gradeSong = (tonic: PitchClass, mode: AnswerMode, verified: SongKey) => tonic === verified.tonic && (mode === '?' || mode === verified.mode);

const PARENT: Record<AnalyserMode, AnalyserMode> = { major: 'major', minor: 'minor', mixolydian: 'major', dorian: 'minor' };
/**
 * The analyser's opinion with Mixolydian read as major and Dorian as minor, for a learner not yet taught the modes:
 * a runner-up that folds into a key already named is dropped, and neighbouring timeline segments that now match merge.
 */
export function foldModes(k: KeyAnalysis): KeyAnalysis {
  const fold = <T extends SongKey>(g: T): T => ({ ...g, mode: PARENT[g.mode] });
  const candidates = k.candidates.map(fold).filter((c, i, all) => all.findIndex((o) => o.tonic === c.tonic && o.mode === c.mode) === i);
  const timeline = k.timeline.map(fold).reduce<KeyAnalysis['timeline']>((out, s) => {
    const last = out.at(-1);
    if (last && last.tonic === s.tonic && last.mode === s.mode) out[out.length - 1] = { ...last, end: s.end };
    else out.push(s);
    return out;
  }, []);
  return { ...k, best: k.best && fold(k.best), candidates, timeline };
}

/** Only the fingerprint's prefix, the answer and the grade: nothing from the audio. */
export function songAttempt(a: {
  fingerprint: string;
  tonic: PitchClass;
  mode: AnswerMode;
  verifiedKey: string | null;
  grade: { correct: boolean } | { selfGrade: 'nailed' | 'close' | 'missed' };
  latencyMs: number;
  now?: number;
}): AttemptRecord {
  const key = keyString(a.tonic, a.mode);
  const t = a.now ?? Date.now();
  return {
    id: v7(),
    skillIds: [SONG_SKILL],
    templateId: SONG_TEMPLATE,
    contentVersion: version,
    generatorVersion: GENERATOR_VERSION,
    seed: 0,
    params: { song: a.fingerprint.slice(0, 16), mode: a.mode, verified: a.verifiedKey !== null, ...(a.verifiedKey ? { verifiedKey: a.verifiedKey } : {}) },
    key,
    timbre: 'song',
    answer: key,
    correct: 'correct' in a.grade ? a.grade.correct : null,
    selfGrade: 'selfGrade' in a.grade ? a.grade.selfGrade : null,
    latencyMs: Math.min(600000, Math.max(0, Math.round(a.latencyMs))),
    clientTs: new Date(t).toISOString(),
  };
}
