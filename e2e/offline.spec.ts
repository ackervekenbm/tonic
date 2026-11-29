// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { expect, test, type Page } from '@playwright/test';
import { OFFLINE_USER } from './global-setup';

const attempts = (page: Page) =>
  page.request.get('/api/attempts?limit=100').then(async (r) => ((await r.json()) as { attempts: unknown[] }).attempts.length);

async function answer(page: Page, n: number) {
  for (let i = 0; i < n; i++) {
    await expect(page.getByText('Which note has the dot?')).toBeVisible(); // the first lesson: name the marked key
    for (const k of '1234') await page.keyboard.press(k); // the first key answers
    await page.waitForTimeout(450); // the player ignores "continue" right after an answer
    await page.getByRole('button', { name: 'Tap anywhere to continue' }).click();
  }
}

// Review Focus 5: an offline reload mid-week still opens the app, practice works, and attempts sync once back online.
test('works offline and syncs when back online', async ({ page, context }) => {
  test.setTimeout(90_000);
  await page.goto('/login');
  await page.getByLabel('Email').fill(OFFLINE_USER.email);
  await page.getByLabel('Password').fill(OFFLINE_USER.password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Ready when you are.' })).toBeVisible();

  // The lesson flow once online: warm-up, then the scored questions.
  await page.getByRole('link', { name: 'Start your first lesson' }).click();
  await page.getByRole('link', { name: 'Warm up' }).click();
  await expect(page.getByText("Warm-up · doesn't count")).toBeVisible();
  // The lesson page's Warm up tap already unlocked audio, so no sound gate: straight to the audio check.
  await page.getByRole('button', { name: 'Yes', exact: true }).click();
  await page.getByRole('button', { name: 'Skip for now' }).click(); // the optional tap calibration
  for (let i = 0; i < 5; i++) {
    await expect(page.getByText('Which note has the dot?')).toBeVisible();
    await page.keyboard.press('1');
    await page.waitForTimeout(450);
    await page.getByRole('button', { name: 'Tap anywhere to continue' }).click();
  }
  await page.getByRole('button', { name: 'Start' }).click();
  await answer(page, 3);
  await expect.poll(() => attempts(page), { timeout: 10_000 }).toBe(3);

  // The service worker controls the page, so the app shell is precached.
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller)
      await new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }));
  });

  // Piano samples are cached on first play, so offline questions sound the same.
  const cachedSamples = () => page.evaluate(async () => (await (await caches.open('samples')).keys()).length);
  await expect.poll(cachedSamples).toBeGreaterThan(0);

  await context.setOffline(true);
  await page.goto('/');
  await expect(page.getByRole('link', { name: 'Start practice' })).toBeVisible();
  await page.getByRole('link', { name: 'Start practice' }).click();
  // Today's session (no lesson page tapped first): the full sound gate.
  await page.getByRole('button', { name: 'Tap to enable sound' }).click();
  await answer(page, 2);

  await context.setOffline(false);
  await expect.poll(() => attempts(page), { timeout: 15_000 }).toBe(5);
});
