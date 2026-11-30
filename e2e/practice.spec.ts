// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { expect, test } from '@playwright/test';
import { USER } from './global-setup';

// The first lesson's status line: "Not started" until its attempts are on this device.
const status = (page: import('@playwright/test').Page) =>
  page.getByRole('img', { name: /abilities mastered/ }).first().locator('..').locator('p.text-muted').innerText();

async function login(page: import('@playwright/test').Page) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(USER.email);
  await page.getByLabel('Password').fill(USER.password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Ready when you are.' })).toBeVisible();
}

test('practice, sync and re-login keep progress', async ({ page }) => {
  test.setTimeout(60_000); // five warm-up questions plus three scored ones
  await login(page);
  await page.getByRole('link', { name: 'Start practice' }).first().click();
  await page.waitForURL(/\/learn\//);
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

  for (let i = 0; i < 3; i++) {
    await expect(page.getByText('Which note has the dot?')).toBeVisible();
    // The first key answers; the rest are ignored.
    for (const k of '1234') await page.keyboard.press(k);
    await page.waitForTimeout(450); // the player ignores "continue" for 400 ms after an answer (double-tap guard)
    await page.getByRole('button', { name: /anywhere.* to continue$/ }).click();
  }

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
