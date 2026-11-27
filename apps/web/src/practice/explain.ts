import { useLingui } from '@lingui/react/macro';
import type { Degree } from '@tonic/engine';

/** One line on how the answer resolves home; mirrors `resolution()` in the engine (2-4 walk down, 5-7 climb up). */
export function useExplain(): (degree: Degree) => string {
  const { t } = useLingui();
  return (degree) =>
    ({
      '1': t`1 is home: nothing left to resolve.`,
      '2': t`2 steps down to 1: hear it settle.`,
      '3': t`3 walks down through 2 to home.`,
      '4': t`4 walks down through 3 and 2 to home.`,
      '5': t`5 climbs through 6 and 7 up to home: hear how it pulls there.`,
      '6': t`6 climbs through 7 up to home.`,
      '7': t`7 leans straight up into home.`,
    })[degree];
}
