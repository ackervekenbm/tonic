// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

/** Key profiles: the weight of each pitch class above the tonic (index 0 = tonic). */
export type ProfileId = 'krumhansl' | 'temperley' | 'albrecht' | 'pop';

export const PROFILES: Record<ProfileId, { major: number[]; minor: number[] }> = {
  // Krumhansl & Kessler (1982), probe-tone ratings
  krumhansl: {
    major: [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88],
    minor: [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17],
  },
  // Temperley (1999), revised from Krumhansl-Kessler
  temperley: {
    major: [5, 2, 3.5, 2, 4.5, 4, 2, 4.5, 2, 3.5, 1.5, 4],
    minor: [5, 2, 3.5, 4.5, 2, 4, 2, 4.5, 3.5, 2, 1.5, 4],
  },
  // Albrecht & Shanahan (2013), pitch-class distributions of a classical corpus
  albrecht: {
    major: [0.238, 0.006, 0.111, 0.006, 0.137, 0.094, 0.016, 0.214, 0.009, 0.08, 0.008, 0.081],
    minor: [0.22, 0.006, 0.104, 0.123, 0.019, 0.103, 0.012, 0.214, 0.062, 0.022, 0.061, 0.052],
  },
  // shortcut: hand-set for pop (strong 1 and 5, a common flat 7), not from a corpus; refit from labelled songs when the real-song suite has enough
  pop: {
    major: [1, 0.1, 0.55, 0.1, 0.7, 0.55, 0.1, 0.85, 0.1, 0.55, 0.25, 0.35],
    minor: [1, 0.1, 0.5, 0.7, 0.1, 0.55, 0.1, 0.85, 0.5, 0.15, 0.55, 0.25],
  },
};

/** The profile with the best mean MIREX score on the synthetic accuracy suite. */
export const DEFAULT_PROFILE: ProfileId = 'temperley';
