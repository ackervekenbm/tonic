// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

// Local real-song report: pnpm test:analyser:songs <dir>, with <dir>/labels.csv as `file,tonic,mode`
// (e.g. `song1.mp3,A,minor`). Nothing here runs in CI and no audio leaves the machine. Always exits 0.
import { readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { OfflineAudioContext } from 'node-web-audio-api';
import { PROFILES, mirexScore, type AnalyserMode, type ProfileId } from '../src/analyser';
import { chromagram, estimateTuning } from '../src/analyser/chroma';
import { keyFromChroma } from '../src/analyser/key';
import { KEY_SPELLING, type PitchClass } from '../src/theory';

const SR = 11025;
const NAMES: Record<string, number> = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
const MODES = ['major', 'minor', 'mixolydian', 'dorian'];
const ids = Object.keys(PROFILES) as ProfileId[];

async function main() {
  const arg = process.argv[2];
  if (!arg) return console.log('usage: pnpm test:analyser:songs <dir>   (<dir>/labels.csv: file,tonic,mode)');
  const dir = resolve(process.env.INIT_CWD ?? process.cwd(), arg);
  const rows = (await readFile(join(dir, 'labels.csv'), 'utf8')).split(/\r?\n/).map((l) => l.split(',').map((s) => s.trim()))
    .filter(([file, tonic, mode]) => file && tonic && mode && file !== 'file');
  const totals = Object.fromEntries(ids.map((id) => [id, 0]));
  const report = [];
  let n = 0;
  for (const [file, tonicName, mode] of rows) {
    const tonic = NAMES[tonicName!];
    if (tonic === undefined || !MODES.includes(mode!)) { console.warn(`skipped ${file}: unknown key ${tonicName} ${mode}`); continue; }
    try {
      const bytes = await readFile(join(dir, file!));
      const buf = await new OfflineAudioContext(1, 1, SR).decodeAudioData(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
      const x = mono(buf);
      const cents = estimateTuning(x, SR);
      const c = chromagram(x, SR, { tuningCents: cents });
      const row: Record<string, string | number> = { file: file!, truth: `${tonicName} ${mode}`, cents };
      for (const profile of ids) {
        const g = keyFromChroma(c, x.length / SR, cents, { profile }).best;
        const s = g ? mirexScore(g, { tonic: tonic as PitchClass, mode: mode as AnalyserMode }) : 0;
        totals[profile]! += s;
        row[profile] = g ? `${KEY_SPELLING[g.tonic]} ${g.mode} (${s})` : 'no clear key (0)';
      }
      report.push(row);
      n++;
    } catch (e) {
      console.warn(`skipped ${file}: ${(e as Error).message}`);
    }
  }
  console.table(report);
  console.table(Object.fromEntries(ids.map((id) => [id, { meanMirex: n ? +(totals[id]! / n).toFixed(3) : 0 }])));
}

/** Mono at 11025 Hz: decodeAudioData already resamples to the context rate; this averages the channels. */
function mono(buf: { numberOfChannels: number; length: number; sampleRate: number; getChannelData(c: number): Float32Array }) {
  if (buf.sampleRate !== SR) throw new Error(`decoded at ${buf.sampleRate} Hz, expected ${SR}`);
  const out = new Float32Array(buf.length);
  for (let ch = 0; ch < buf.numberOfChannels; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < out.length; i++) out[i]! += d[i]! / buf.numberOfChannels;
  }
  return out;
}

main().catch((e) => console.error(e));
