// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { expect, test } from '@playwright/test';
import { USER } from './global-setup';

// A 3 s mono WAV of a 220 Hz tone: something the Song lab can open.
function wav(seconds = 3, rate = 22050): Buffer {
  const n = seconds * rate;
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + n * 2, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(8000 * Math.sin((2 * Math.PI * 220 * i) / rate)), 44 + i * 2);
  return b;
}

// The first lesson's status line: "Not started" until its attempts are on this device.
const status = (page: import('@playwright/test').Page) =>
  page.getByRole('heading', { name: 'Name the white keys' }).locator('xpath=following-sibling::p').innerText();

// The marked key's letter, read from the page: the keyboard runs from C3 (MIDI 48) in order, one button per key.
const NATURALS: Record<number, string> = { 0: 'C', 2: 'D', 4: 'E', 5: 'F', 7: 'G', 9: 'A', 11: 'B' };
const markedLetter = (page: import('@playwright/test').Page) =>
  page.evaluate(() => {
    const keys = Array.from(document.querySelector('[role=group]')!.children);
    return keys.findIndex((k) => (k.getAttribute('aria-label') ?? '').startsWith('Marked key'));
  }).then((i) => NATURALS[(48 + i) % 12]!);

// One question of Name the white keys: read the marked key, name it, continue.
async function answerRight(page: import('@playwright/test').Page, pad?: import('@playwright/test').Locator) {
  await expect(page.getByText('Which note has the dot?')).toBeVisible();
  const top = pad && (await pad.boundingBox())!.y;
  await page.getByRole('button', { name: await markedLetter(page), exact: true }).click();
  const next = page.getByRole('button', { name: /anywhere.* to continue$/ });
  await expect(next).toBeVisible();
  // On a phone the pad stays put when the feedback and its continue line appear.
  if (pad) expect(Math.abs((await pad.boundingBox())!.y - top!)).toBeLessThan(2);
  await page.waitForTimeout(450); // the player ignores "continue" for 400 ms after an answer (double-tap guard)
  await next.click();
}

async function login(page: import('@playwright/test').Page) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(USER.email);
  await page.getByLabel('Password').fill(USER.password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: /^(Welcome to Tonic|Ready when you are)\.$/ })).toBeVisible();
}

test('practice, test, sync and re-login keep progress', async ({ page }) => {
  test.setTimeout(240_000); // a practice round of 10, a test of 20, then the Song lab
  await login(page);
  // A new learner is welcomed, with one way into the first lesson's page.
  await expect(page.getByRole('heading', { name: 'Welcome to Tonic.' })).toBeVisible();
  await page.getByRole('link', { name: /Start the first lesson$/ }).click();
  await page.waitForURL(/\/learn\/nk-keyboard$/);
  await page.getByRole('link', { name: 'Start practice' }).click();
  // The first practice round, guided and unscored. Naming keys is silent: no sound gate or audio check before it.
  await expect(page.getByText('Practice · 1/10')).toBeVisible();
  await page.setViewportSize({ width: 390, height: 664 });
  const pad = page.locator('button[aria-keyshortcuts="1"]');
  for (let i = 0; i < 10; i++) await answerRight(page, i < 3 ? pad : undefined);
  await page.setViewportSize({ width: 1280, height: 720 });

  // Ten right: ready for the test, 20 questions.
  await expect(page.getByRole('heading', { name: '10 of 10 right.' })).toBeVisible();
  await page.getByRole('link', { name: 'Take the test' }).click();
  await expect(page.getByText('Test · 1/20')).toBeVisible();
  for (let i = 0; i < 20; i++) await answerRight(page);
  await expect(page.getByRole('heading', { name: 'Passed: 20 of 20.' })).toBeVisible();
  await expect(page.getByRole('link', { name: /^Next lesson: / })).toBeVisible();

  // The end screen has the tab bar. Today now offers the next lesson, not the one just passed.
  await page.getByRole('link', { name: 'Today', exact: true }).click();
  await expect(page.getByRole('link', { name: /, (Read|Practise)$/ })).not.toHaveAttribute('href', /nk-keyboard$/);

  // The outbox flushes on a debounce; reload also triggers a flush on load.
  await page.reload();
  const attempts = () => page.request.get('/api/attempts?limit=100').then((r) => r.json() as Promise<{ attempts: unknown[] }>);
  await expect.poll(async () => (await attempts()).attempts.length).toBe(30);

  await page.goto('/learn');
  await expect(page.getByRole('heading', { name: 'Learn' })).toBeVisible();
  await expect.poll(() => status(page)).toMatch(/^Passed/);
  const before = await status(page);

  // Song lab on a phone: first-use intros show one at a time in page order and never appear mid-tap, so a first press
  // on Major (fresh intros in this browser) lands where it was aimed.
  await page.setViewportSize({ width: 390, height: 664 });
  await page.goto('/song-lab');
  await page.locator('input[type=file]').setInputFiles({ name: 'tone.wav', mimeType: 'audio/wav', buffer: wav() });
  await expect(page.getByRole('button', { name: 'Got it' })).toHaveCount(1);
  await expect(page.getByText(/^Loop a phrase/)).toBeVisible();
  const major = page.getByRole('button', { name: 'Major', exact: true });
  await major.scrollIntoViewIfNeeded();
  const was = (await major.boundingBox())!;
  await page.mouse.move(was.x + was.width / 2, was.y + was.height / 2);
  await page.mouse.down();
  // nothing mounted above it mid-press (an intro would move it 150+ px; the press scales it a little)
  expect(Math.abs((await major.boundingBox())!.y - was.y)).toBeLessThan(10);
  await page.mouse.up();
  await expect(major).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Got it' })).toHaveCount(1); // still the loop's intro, no flash
  await expect(page.getByText(/^Loop a phrase/)).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 720 });

  // Settings have their own page, linked from Profile, each page its own title.
  await page.goto('/profile');
  await expect(page).toHaveTitle('Profile · Tonic');
  await page.getByRole('link', { name: /^Settings/ }).click();
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  await expect(page).toHaveTitle('Settings · Tonic');
  await expect(page.getByRole('radio', { name: 'System' })).toBeChecked();
  await page.getByRole('main').getByRole('link', { name: 'Profile', exact: true }).click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
  await login(page);
  await page.goto('/learn');
  await expect.poll(() => status(page)).toBe(before);
});
