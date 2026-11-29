// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { t } from '@lingui/core/macro';
import { degreeLabel, MODE_OFFSETS, type Degree, type Mode } from '@tonic/engine';

/** A degree as said, translated: "flat 3" where the mode lowers it, else the number. Pair it with `degreeLabel` ("♭3") on screen. */
export const degreeName = (mode: Mode, d: Degree): string => (degreeLabel(mode, d).startsWith('♭') ? t`flat ${d}` : d);

/** The degree a skill id names, as shown: `degree.3.minor` → '♭3', `degree.5.major` → '5'; null for other skills (`mode.major-minor`). */
export function skillDegree(skill: string): string | null {
  const [, d = '', mode = ''] = skill.split('.');
  return /^[1-7]$/.test(d) && mode in MODE_OFFSETS ? degreeLabel(mode as Mode, d as Degree) : null;
}
