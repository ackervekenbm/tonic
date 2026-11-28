import type { Percussion } from './audio/engine';

/** Seconds. `voice`: a percussion hit in a mixed play() (a groove), overriding the call's timbre. */
export interface NoteEvent { midi: number; time: number; duration: number; velocity: number; voice?: Percussion }
