// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

export interface SampleManifest { baseUrl: string; samples: { midi: number; file: string }[] }

const NAMES = ['C', 'Cs', 'D', 'Ds', 'E', 'F', 'Fs', 'G', 'Gs', 'A', 'As', 'B'];
const fileFor = (midi: number) => `${NAMES[midi % 12]}${Math.floor(midi / 12) - 1}.mp3`;

// Salamander subset: A0 (21) .. C8 (108), every 3rd semitone. Fetched by scripts/fetch-piano-samples.mjs.
export const PIANO_MANIFEST: SampleManifest = {
  baseUrl: '/samples/piano/',
  samples: Array.from({ length: 30 }, (_, i) => 21 + 3 * i).map((midi) => ({ midi, file: fileFor(midi) })),
};

export function nearestSample(m: SampleManifest, midi: number): { file: string; playbackRate: number } {
  // Strict `<` over ascending samples keeps the lower one on ties.
  const s = m.samples.reduce((best, c) => (Math.abs(c.midi - midi) < Math.abs(best.midi - midi) ? c : best));
  return { file: s.file, playbackRate: 2 ** ((midi - s.midi) / 12) };
}
