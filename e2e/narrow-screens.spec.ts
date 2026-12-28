// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { expect, test, type Page } from '@playwright/test';
import { WIDE_USER } from './global-setup';
import { BASE_URL } from './playwright.config';

// Long names (email, first name, song titles) on a phone: nothing is wider than the screen.
// A layout check needs a real browser (jsdom has no layout), so it runs here, on the built app.

// Its own client address: its sign-in would otherwise use up another spec's sign-in rate limit.
test.use({ viewport: { width: 390, height: 844 }, extraHTTPHeaders: { 'x-forwarded-for': '10.9.0.2' } });

const TITLES = ['The Beatles - Here Comes The Sun (Remastered 2009)', 'A'.repeat(90)];

/** A second of silence: enough for the browser to decode. */
function wav(seed: number) {
  const n = 8000, b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(16000, 28);
  b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  b.writeInt16LE(seed, 44);
  return b;
}

// Against the set width: a mobile browser grows innerWidth to fit what overflows.
const fits = async (page: Page, what: string) =>
  expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth), what).toBeLessThanOrEqual(page.viewportSize()!.width);

test('long names and song titles fit a phone', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill(WIDE_USER.email);
  await page.getByLabel('Password').fill(WIDE_USER.password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Welcome to Tonic.' })).toBeVisible();
  await fits(page, 'Today');
  await page.setViewportSize({ width: 320, height: 568 });
  await fits(page, 'Today at 320');
  await page.setViewportSize({ width: 390, height: 844 });

  const headers = { origin: BASE_URL };
  for (const [i, title] of TITLES.entries()) {
    const res = await page.request.put(`/api/songs/${String(i).padStart(64, 'b')}`, { headers, data: { title, verifiedKey: 'A:minor', updatedAt: new Date().toISOString() } });
    expect(res.ok()).toBe(true);
  }
  // Twelve weeks of practice calendar.
  const old = { id: '018f0000-0000-7000-8000-00000000beef', skillIds: ['notes.naturals'], templateId: 'name-naturals', contentVersion: 'abcdefabcdef', generatorVersion: 1, seed: 1, params: {}, key: 'C:major', timbre: 'piano', answer: '1', correct: true, selfGrade: null, latencyMs: 1000, clientTs: new Date(Date.now() - 100 * 864e5).toISOString() };
  expect((await page.request.post('/api/attempts/batch', { headers, data: { attempts: [old] } })).ok()).toBe(true);

  // A file of this device too, in the list above the account's.
  await page.goto('/song-lab');
  await page.locator('input[type=file]').setInputFiles({ name: `${TITLES[1]}.wav`, mimeType: 'audio/wav', buffer: wav(1) });
  await expect(page).toHaveURL(/\/song-lab\/[0-9a-f]{64}$/);
  await page.goto('/song-lab');
  await expect(page.getByRole('list', { name: 'Saved in your account' }).getByRole('listitem')).toHaveCount(2);
  await expect(page.getByRole('link', { name: TITLES[1] })).toBeVisible();
  await fits(page, 'Song lab');

  await page.reload(); // pull the old answer
  await page.goto('/profile');
  const calendar = page.getByRole('img', { name: 'Practice days' });
  await expect(page.getByText(/Practised on \d+ days? in the last 12 weeks/)).toBeAttached();
  await fits(page, 'Profile');
  await page.setViewportSize({ width: 320, height: 568 });
  await fits(page, 'Profile at 320');
  // The calendar scrolls in its own box, from the keyboard too, showing the newest week.
  const scroller = calendar.locator('..');
  await expect(scroller).toHaveAttribute('tabindex', '0');
  const right = async () => (await calendar.boundingBox())!.x + (await calendar.boundingBox())!.width;
  expect(await scroller.evaluate((e) => e.scrollWidth > e.clientWidth)).toBe(true);
  expect(await right()).toBeLessThanOrEqual(320);

  // The sidebar keeps its width: the email is cut off, not the page widened.
  await page.setViewportSize({ width: 1440, height: 900 });
  await fits(page, 'Profile at 1440');
  const link = page.getByRole('link', { name: new RegExp(WIDE_USER.email.slice(0, 20)) });
  expect((await link.boundingBox())!.width).toBeLessThanOrEqual(240);
});
