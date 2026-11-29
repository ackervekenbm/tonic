// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

// Downloads the Salamander Grand Piano subset (A0..C8, every 3rd semitone) used by
// PIANO_MANIFEST in packages/engine/src/audio/samples.ts, and records its credit. Idempotent.
/* global fetch, console */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = 'https://tonejs.github.io/audio/salamander/';
const samplesDir = join(dirname(fileURLToPath(import.meta.url)), '../apps/web/public/samples');
const outDir = join(samplesDir, 'piano');
const NAMES = ['C', 'Cs', 'D', 'Ds', 'E', 'F', 'Fs', 'G', 'Gs', 'A', 'As', 'B'];
const files = Array.from({ length: 30 }, (_, i) => 21 + 3 * i).map((m) => `${NAMES[m % 12]}${Math.floor(m / 12) - 1}.mp3`);

mkdirSync(outDir, { recursive: true });
for (const file of files) {
  const dest = join(outDir, file);
  if (existsSync(dest) && statSync(dest).size > 0) continue;
  const res = await fetch(SRC + file);
  if (!res.ok) throw new Error(`${SRC + file}: HTTP ${res.status}`);
  writeFileSync(dest, new Uint8Array(await res.arrayBuffer()));
  console.log(`fetched ${file}`);
}

const creditsPath = join(samplesDir, 'CREDITS.json');
const credits = JSON.parse(readFileSync(creditsPath, 'utf8'));
const piano = {
  pack: 'piano',
  name: 'Salamander Grand Piano V3',
  author: 'Alexander Holm',
  license: 'CC-BY 3.0',
  licenseUrl: 'https://creativecommons.org/licenses/by/3.0/',
  url: 'https://archive.org/details/SalamanderGrandPianoV3',
};
credits.samples = [...(credits.samples ?? []).filter((s) => s.pack !== 'piano'), piano];
writeFileSync(creditsPath, JSON.stringify(credits, null, 2) + '\n');
