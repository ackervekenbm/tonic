// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import type { Percussion } from './audio/engine';
import type { Timbre } from './exercises/degreeId';

/** An arrangement's pitched parts (`arrangement.ts`). */
export type Part = 'bass' | 'chords' | 'melody';
/**
 * Seconds. `voice`: a percussion hit in a mixed play() (a groove), overriding the call's timbre; `timbre`: this note's own
 * timbre, so one play() mixes parts; `part`: which arrangement part it belongs to.
 */
export interface NoteEvent { midi: number; time: number; duration: number; velocity: number; voice?: Percussion; timbre?: Timbre; part?: Part }
