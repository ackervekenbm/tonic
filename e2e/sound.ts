// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import type { Page } from '@playwright/test';

// Records the piano samples the app starts (window.__notes), to learn what a question played. Add with addInitScript.
export const SPY = `(() => {
  const PC = { C: 0, Ds: 3, Fs: 6, A: 9 };
  const urls = new WeakMap(), files = new WeakMap();
  const ab = Response.prototype.arrayBuffer;
  Response.prototype.arrayBuffer = async function () { const b = await ab.call(this); urls.set(b, this.url); return b; };
  const dec = BaseAudioContext.prototype.decodeAudioData;
  BaseAudioContext.prototype.decodeAudioData = async function (b, ...r) { const u = urls.get(b); const out = await dec.call(this, b, ...r); if (u) files.set(out, u); return out; };
  window.__notes = [];
  const start = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (when, ...r) {
    const m = this.buffer && files.get(this.buffer)?.match(/\\/(A|C|Ds|Fs)(\\d)\\.mp3/);
    if (m) window.__notes.push({ when: +(when || 0).toFixed(2), midi: Math.round(12 * (+m[2] + 1) + PC[m[1]] + 12 * Math.log2(this.playbackRate.value)) });
    return start.call(this, when, ...r);
  };
})();`;

/** How many piano notes the page has started so far. */
export const notesPlayed = (page: Page) => page.evaluate(() => (window as unknown as { __notes: unknown[] }).__notes.length);

/** The major-key degrees played after the last cadence chord (3 or more notes at once), home its bass (I). */
export async function afterCadence(page: Page): Promise<string[]> {
  const notes = await page.evaluate(() => (window as unknown as { __notes: { when: number; midi: number }[] }).__notes);
  const at = new Map<number, number[]>();
  for (const n of notes) at.set(n.when, [...(at.get(n.when) ?? []), n.midi]);
  const groups = [...at.entries()].sort((a, b) => a[0] - b[0]).map(([, ms]) => ms.sort((a, b) => a - b));
  const chords = groups.flatMap((g, i) => (g.length >= 3 ? [i] : []));
  const root = groups[chords.at(-1)!]![0]! % 12;
  const DEGREE: Record<number, string> = { 0: '1', 2: '2', 4: '3', 5: '4', 7: '5', 9: '6', 11: '7' };
  return groups.slice(chords.at(-1)! + 1).map((g) => DEGREE[(g[0]! - root + 120) % 12]!);
}
