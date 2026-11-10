import { masteryOf, type Mastery } from '@tonic/engine';
import { useEffect, useState } from 'react';
import { useAttemptLog } from '../components/Shell';
import { content } from '../practice/usePracticeSession';

/** Mastery per skill, recomputed from the device log whenever it changes. */
export function useMastery(): Map<string, Mastery> {
  const log = useAttemptLog();
  const [map, setMap] = useState(() => new Map<string, Mastery>());
  useEffect(() => {
    let live = true;
    const load = () =>
      void log.all().then(
        (attempts) => live && setMap(new Map(content.skills.map((s) => [s.id, masteryOf(attempts, s.id)]))),
        (err: unknown) => console.error('mastery unavailable', err),
      );
    load();
    const off = log.subscribe(load);
    return () => {
      live = false;
      off();
    };
  }, [log]);
  return map;
}

export const isMastered = (m: Map<string, Mastery>, skillId: string) => m.get(skillId)?.mastered === true;

/** First lesson with an unmastered skill, else the last lesson. */
export const nextLessonId = (m: Map<string, Mastery>) =>
  (content.lessons.find((l) => l.skills.some((s) => !isMastered(m, s))) ?? content.lessons.at(-1)!).id;
