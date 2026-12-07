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
  page.getByRole('img', { name: /abilities mastered/ }).first().locator('..').locator('p.text-muted').innerText();

async function login(page: import('@playwright/test').Page) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(USER.email);
  await page.getByLabel('Password').fill(USER.password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: /^(Welcome to Tonic|Ready when you are)\.$/ })).toBeVisible();
}

test('practice, sync and re-login keep progress', async ({ page }) => {
  test.setTimeout(90_000); // five warm-up questions plus three scored ones, then the Song lab
  await login(page);
  // A new learner is welcomed, with one way into the first lesson's page.
  await expect(page.getByRole('heading', { name: 'Welcome to Tonic.' })).toBeVisible();
  await page.getByRole('link', { name: 'Start the first lesson' }).click();
  await page.waitForURL(/\/learn\/nk-keyboard$/);
  await page.getByRole('link', { name: 'Start practice' }).click();
  await expect(page.getByText("Warm-up · doesn't count")).toBeVisible();
  // Naming keys is silent: no sound gate or audio check before it.

  // First visit: an unscored warm-up. The first lesson names the key with the dot; 1 picks the first name.
  for (let i = 0; i < 5; i++) {
    await expect(page.getByText('Which note has the dot?')).toBeVisible();
    await page.keyboard.press('1');
    await page.waitForTimeout(450);
    await page.getByRole('button', { name: /anywhere.* to continue$/ }).click();
  }
  await page.getByRole('button', { name: 'Start' }).click();

  // On a phone the pad stays put when the feedback and its continue line appear.
  await page.setViewportSize({ width: 390, height: 664 });
  const pad = page.locator('button[aria-keyshortcuts="1"]');
  for (let i = 0; i < 3; i++) {
    await expect(page.getByText('Which note has the dot?')).toBeVisible();
    const top = (await pad.boundingBox())!.y;
    // The first key answers; the rest are ignored.
    for (const k of '1234') await page.keyboard.press(k);
    await expect(page.getByRole('button', { name: /anywhere.* to continue$/ })).toBeVisible();
    expect(Math.abs((await pad.boundingBox())!.y - top)).toBeLessThan(2);
    await page.waitForTimeout(450); // the player ignores "continue" for 400 ms after an answer (double-tap guard)
    await page.getByRole('button', { name: /anywhere.* to continue$/ }).click();
  }
  await page.setViewportSize({ width: 1280, height: 720 });

  // Today now offers the daily session.
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Start practice' })).toHaveAttribute('href', '/session');

  // The outbox flushes on a debounce; reload also triggers a flush on load.
  await page.reload();
  const attempts = () => page.request.get('/api/attempts?limit=100').then((r) => r.json() as Promise<{ attempts: unknown[] }>);
  await expect.poll(async () => (await attempts()).attempts.length).toBe(3);

  await page.goto('/learn');
  await expect(page.getByRole('heading', { name: 'Learn' })).toBeVisible();
  await expect.poll(() => status(page)).not.toBe('Not started');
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
