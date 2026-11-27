import { expect, test } from '@playwright/test';
import { USER } from './global-setup';

// The first lesson's status line: "Not started" until its attempts are on this device.
const status = (page: import('@playwright/test').Page) =>
  page.getByRole('img', { name: /skills mastered/ }).first().locator('..').locator('p.text-muted').innerText();

async function login(page: import('@playwright/test').Page) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(USER.email);
  await page.getByLabel('Password').fill(USER.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('link', { name: 'Start practice' })).toBeVisible();
}

test('practice, sync and re-login keep progress', async ({ page }) => {
  test.setTimeout(60_000); // five warm-up questions plus three scored ones, each with its cadence
  await login(page);
  // shortcut: marks the first lesson read via storage until the lesson page marks it (Task 1.4 rewrites this test).
  const { user } = await page.request.get('/api/auth/get-session').then((r) => r.json() as Promise<{ user: { id: string } }>);
  await page.evaluate((id) => localStorage.setItem(`tonic.seen.${id}`, '["home-1-vs-5"]'), user.id);
  await page.getByRole('link', { name: 'Start practice' }).click();
  await page.getByRole('button', { name: 'Tap to enable sound' }).click();

  // First visit: an unscored warm-up. 1 previews (both lessons offer it), Enter checks.
  for (let i = 0; i < 5; i++) {
    await expect(page.getByText('Which degree was it?')).toBeVisible();
    await page.keyboard.press('1');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(450);
    await page.getByRole('button', { name: 'Tap anywhere to continue' }).click();
  }
  await page.getByRole('button', { name: 'Start' }).click();

  for (let i = 0; i < 3; i++) {
    await expect(page.getByText('Which degree was it?')).toBeVisible();
    // Only keys among the question's choices count; the first valid one answers, the rest are ignored.
    for (const k of '1234567') await page.keyboard.press(k);
    await page.waitForTimeout(450); // the player ignores "continue" for 400 ms after an answer (double-tap guard)
    await page.getByRole('button', { name: 'Tap anywhere to continue' }).click();
  }

  // The outbox flushes on a debounce; reload also triggers a flush on load.
  await page.reload();
  const attempts = () => page.request.get('/api/attempts?limit=100').then((r) => r.json() as Promise<{ attempts: unknown[] }>);
  await expect.poll(async () => (await attempts()).attempts.length).toBe(3);

  await page.goto('/learn');
  await expect(page.getByRole('heading', { name: 'Learn' })).toBeVisible();
  await expect.poll(() => status(page)).not.toBe('Not started');
  const before = await status(page);

  await page.goto('/profile');
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
  await login(page);
  await page.goto('/learn');
  await expect.poll(() => status(page)).toBe(before);
});
