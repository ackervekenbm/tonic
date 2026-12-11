// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { expect, test } from '@playwright/test';
import { DEGREE_USER } from './global-setup';
import { afterCadence, notesPlayed, SPY } from './sound';

// The core loop on the built app: a cadence, a note, the degree pad. Opens Finding home's first lesson directly.
test('a Finding home guided practice question: cadence, preview on the pad, Enter checks', async ({ page }) => {
  test.setTimeout(60_000);
  await page.addInitScript(SPY);
  await page.goto('/login');
  await page.getByLabel('Email').fill(DEGREE_USER.email);
  await page.getByLabel('Password').fill(DEGREE_USER.password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: /^(Welcome to Tonic|Ready when you are)\.$/ })).toBeVisible();
  await page.goto('/learn/home-1-vs-5');
  await page.getByRole('link', { name: 'Start practice' }).last().click();
  await expect(page.getByText('Practice · 1/10')).toBeVisible();
  // The sound gate, unless the browser lets audio start, then "Did you hear a chord?" (once per device).
  const gate = page.getByRole('button', { name: 'Tap to enable sound' }).first(), yes = page.getByRole('button', { name: 'Yes' });
  await expect(gate.or(yes)).toBeVisible();
  if (await gate.isVisible()) await gate.click();
  await yes.click();

  const one = page.getByRole('button', { name: 'Degree 1', exact: true }), five = page.getByRole('button', { name: 'Degree 5', exact: true });
  await expect(one).toBeEnabled({ timeout: 30_000 });
  const played = await afterCadence(page);
  expect(played).toHaveLength(1);
  const degree = played[0]!;
  expect(['1', '5']).toContain(degree);

  // A key outside the choices does nothing.
  await page.keyboard.press('3');
  await expect(one).toHaveAttribute('aria-pressed', 'false');
  await expect(five).toHaveAttribute('aria-pressed', 'false');
  // In the first round a pick previews its note and selects it; Enter checks.
  const before = await notesPlayed(page);
  await page.keyboard.press(degree);
  await expect(degree === '1' ? one : five).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => notesPlayed(page)).toBeGreaterThan(before);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status')).toContainText(/^Correct/);
});
