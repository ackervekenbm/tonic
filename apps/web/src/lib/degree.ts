// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { t } from '@lingui/core/macro';
import { degreeLabel, MODE_OFFSETS, type Degree, type Mode } from '@tonic/engine';

/** A degree as said, translated: "flat 3" where the mode lowers it, else the number. Pair it with `degreeLabel` ("♭3") on screen. */
export const degreeName = (mode: Mode, d: Degree): string => (degreeLabel(mode, d).startsWith('♭') ? t`flat ${d}` : d);

/** Marks after a degree label for a note below home's octave or above it (U+0323 dot below, U+0307 dot above), as `Spoken` reads them. */
export const OCTAVE_MARK: Record<number, string> = { [-1]: '\u0323', 0: '', 1: '\u0307' };

/** A note as said, with its octave: "low 5", "high 1", "flat 7"; as lesson captions name dictation's low 5 and high 1. */
export const octaveName = (mode: Mode, d: Degree, octave: number): string => {
  const name = degreeName(mode, d);
  return octave < 0 ? t`low ${name}` : octave > 0 ? t`high ${name}` : name;
};

/** The degree a skill id names, as shown: `degree.3.minor` → '♭3', `degree.5.major` → '5'; null for other skills (`mode.major-minor`). */
export function skillDegree(skill: string): string | null {
  const [, d = '', mode = ''] = skill.split('.');
  return /^[1-7]$/.test(d) && mode in MODE_OFFSETS ? degreeLabel(mode as Mode, d as Degree) : null;
}
