// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { expect, it } from 'vitest';
import { DEFAULT_PROFILE, PROFILES, mirexScore, type AnalyserMode, type ProfileId } from '../src/analyser';
import { chromagram, estimateTuning } from '../src/analyser/chroma';
import { keyFromChroma } from '../src/analyser/key';
import type { PitchClass } from '../src/theory';
import { renderSynth } from './fixtures/synth';
import { PROGRESSIONS, arrangement, cadenceLoop } from './fixtures/songs';

const SR = 11025, SECS = 30;
const MODES: AnalyserMode[] = ['major', 'minor', 'mixolydian', 'dorian'];
const CASES = {
  cadence: (t: number, m: AnalyserMode) => renderSynth({ sr: SR, events: cadenceLoop(t, PROGRESSIONS[m].cadence, SECS) }),
  band: (t: number, m: AnalyserMode) => renderSynth({ sr: SR, events: arrangement(t, m, SECS), noise: 0.0316 }),
  detuned: (t: number, m: AnalyserMode) => renderSynth({ sr: SR, events: arrangement(t, m, SECS), noise: 0.0316, detuneCents: 40 }),
};

it('scores the synthetic suite above the MIREX threshold', () => {
  const ids = Object.keys(PROFILES) as ProfileId[];
  const rows = ids.map(() => ({ mirex: 0, exactTonicMajMin: 0, mirexMajMin: 0, mirexModal: 0 }));
  let n = 0, nMajMin = 0;
  for (const mode of MODES)
    for (let tonic = 0; tonic < 12; tonic++)
      for (const render of Object.values(CASES)) {
        const x = render(tonic, mode);
        const cents = estimateTuning(x, SR);
        const c = chromagram(x, SR, { tuningCents: cents });
        const majMin = mode === 'major' || mode === 'minor';
        n++;
        if (majMin) nMajMin++;
        ids.forEach((profile, p) => {
          const g = keyFromChroma(c, x.length / SR, cents, { profile }).best;
          const s = g ? mirexScore(g, { tonic: tonic as PitchClass, mode }) : 0;
          rows[p]!.mirex += s;
          if (majMin) { rows[p]!.mirexMajMin += s; if (g?.tonic === tonic) rows[p]!.exactTonicMajMin++; } else rows[p]!.mirexModal += s;
        });
      }
  const table = Object.fromEntries(ids.map((id, p) => [id, {
    mirex: +(rows[p]!.mirex / n).toFixed(3),
    mirexMajMin: +(rows[p]!.mirexMajMin / nMajMin).toFixed(3),
    mirexModal: +(rows[p]!.mirexModal / (n - nMajMin)).toFixed(3),
    exactTonicMajMin: +(rows[p]!.exactTonicMajMin / nMajMin).toFixed(3),
  }]));
  console.table(table);
  expect(table[DEFAULT_PROFILE]!.mirex).toBeGreaterThanOrEqual(0.85);
  expect(table[DEFAULT_PROFILE]!.exactTonicMajMin).toBeGreaterThanOrEqual(0.9);
}, 60_000);
