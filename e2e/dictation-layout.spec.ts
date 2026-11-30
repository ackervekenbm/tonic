// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { expect, test, type Page } from '@playwright/test';
import { loadContent } from '../packages/content/src';
import { align, generate, type DictationQuestion } from '../packages/engine/src';
import { LAYOUT_USER } from './global-setup';

// Long dictation feedback on a phone, with a missed and an extra note: everything in view, nothing scrolled away.
// A layout check needs a real browser (jsdom has no layout), so it runs here, on the built app.

// The answer the test writes: note 2 missed, a note added before the last (one slot more than the phrase, two wrong).
const slip = (notes: string[]) => [notes[0]!, ...notes.slice(2, -1), notes.at(-1) === '2' ? '3' : '2', notes.at(-1)!];
// The worst case, every time: seeds whose dict-12-16 phrase has 16 notes and whose slip lines up (a missed and an extra
// note, never compared by place), so the feedback has 17 results. The app draws its seeds through
// crypto.getRandomValues(Uint32Array(1)) (`newSeed`); the page's copy cycles through these.
const template = loadContent().templates.find((t) => t.id === 'dict-12-16')!;
const SEEDS: number[] = [];
for (let seed = 1; SEEDS.length < 3; seed++) {
  if (seed > 2000) throw new Error(`only ${SEEDS.length} of 3 seeds with a 16-note phrase that lines up in 2000`);
  const q = generate(template, seed) as DictationQuestion;
  if (q.notes.length === 16 && align(q, slip(q.notes).join('-')).filter((a) => a.mine === null).length === 1) SEEDS.push(seed);
}
const SEEDED = `(() => {
  const seeds = ${JSON.stringify(SEEDS)}; let n = 0;
  const get = Crypto.prototype.getRandomValues;
  Crypto.prototype.getRandomValues = function (a) {
    if (a instanceof Uint32Array && a.length === 1) { a[0] = seeds[n++ % seeds.length]; return a; }
    return get.call(this, a);
  };
})();`;

// Records the piano samples the app starts (window.__notes), to learn the phrase it played.
const SPY = `(() => {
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

// The phrase as degrees: the notes after the cadence's last chord (3 or more notes at once), home its bass (I).
async function phrase(page: Page): Promise<string[]> {
  const notes = await page.evaluate(() => (window as unknown as { __notes: { when: number; midi: number }[] }).__notes);
  const at = new Map<number, number[]>();
  for (const n of notes) at.set(n.when, [...(at.get(n.when) ?? []), n.midi]);
  const groups = [...at.entries()].sort((a, b) => a[0] - b[0]).map(([, ms]) => ms.sort((a, b) => a - b));
  const chords = groups.flatMap((g, i) => (g.length >= 3 ? [i] : []));
  const root = groups[chords.at(-1)!]![0]! % 12;
  const DEGREE: Record<number, string> = { 0: '1', 2: '2', 4: '3', 5: '4', 7: '5', 9: '6', 11: '7' };
  return groups.slice(chords.at(-1)! + 1).map((g) => DEGREE[(g[0]! - root + 120) % 12]!);
}

for (const [name, viewport] of [['iPhone 13', { width: 390, height: 664 }], ['iPhone SE', { width: 320, height: 568 }]] as const) {
  test.describe(name, () => {
    test.use({ viewport, isMobile: true, hasTouch: true });

    test(`dictation feedback with a missed and an extra note fits a ${viewport.width}×${viewport.height} screen`, async ({ page }) => {
      test.setTimeout(90_000);
      await page.addInitScript(SPY);
      await page.goto('/login');
      await page.addInitScript(SEEDED); // after signing in: the auth client keeps its own randomness
      await page.getByLabel('Email').fill(LAYOUT_USER.email);
      await page.getByLabel('Password').fill(LAYOUT_USER.password);
      await page.getByRole('button', { name: 'Sign in', exact: true }).click();
      await expect(page.getByRole('heading', { name: 'Ready when you are.' })).toBeVisible();
      await page.goto('/learn/mel-long'); // dict-12-16, seeded to 16 notes
      await page.getByRole('link', { name: 'Start practice' }).last().click();
      // The sound gate, unless the browser lets audio start, then "Did you hear a chord?" (once per device).
      const gate = page.getByRole('button', { name: 'Tap to enable sound' }).first(), yes = page.getByRole('button', { name: 'Yes' });
      await expect(gate.or(yes)).toBeVisible();
      if (await gate.isVisible()) await gate.click();
      await yes.click();

      await expect(page.getByRole('button', { name: 'Note 1: empty' })).toBeEnabled({ timeout: 30_000 });
      const notes = await phrase(page);
      expect(notes).toHaveLength(16);
      for (const d of slip(notes)) await page.getByRole('button', { name: `Degree ${d}`, exact: true }).first().click();
      await page.getByRole('button', { name: 'Check' }).click();

      const results = page.getByRole('list', { name: 'Your phrase' }).getByRole('listitem');
      await expect(results).toHaveCount(17);
      await expect(page.locator('[data-result="missed"]')).toHaveCount(1);
      const shown = [
        page.getByRole('link', { name: 'End practice' }),
        page.getByRole('status'),
        page.getByText(/of \d+ notes right/),
        page.getByText(/^Key: /),
        page.getByRole('button', { name: 'Replay' }),
        page.getByRole('button', { name: 'Play yours' }),
        page.getByRole('button', { name: 'Play the phrase' }),
        page.getByRole('button', { name: /anywhere to continue/ }),
        ...(await results.all()),
      ];
      for (const el of shown) await expect(el).toBeInViewport({ ratio: 1 });
      // Nothing scrolls: not the page, not the prompt.
      const scrolled = await page.evaluate(() =>
        [document.scrollingElement!, ...Array.from(document.querySelectorAll('*'))].filter((e) => e.scrollHeight > e.clientHeight + 1 && (e === document.scrollingElement || /auto|scroll/.test(getComputedStyle(e).overflowY))).length,
      );
      expect(scrolled).toBe(0);
      // At most two rows of results.
      const tops = new Set(await results.evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top))));
      expect(tops.size).toBeLessThanOrEqual(2);
      await page.screenshot({ path: test.info().outputPath('feedback.png') });
    });
  });
}
