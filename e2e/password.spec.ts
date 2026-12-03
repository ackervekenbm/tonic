// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { expect, test, type Page } from '@playwright/test';
import { INVITED_USER } from './global-setup';

// Its own client address: its sign-ins would otherwise use up the next spec's sign-in rate limit.
test.use({ extraHTTPHeaders: { 'x-forwarded-for': '10.9.0.1' } });

const signIn = async (page: Page, password: string) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill(INVITED_USER.email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
};

// create-user prints a one-time link; the learner sets their own password with it, then changes it on Profile.
test('an invite link sets the password once; Profile changes it', async ({ page }) => {
  const link = process.env.E2E_INVITE_LINK!;
  expect(link).toContain('/set-password?token=');
  await page.goto(link);
  await page.getByLabel('New password').fill('my very own password');
  await page.getByRole('button', { name: 'Set password' }).click();
  await expect(page.getByText('Your password is set.')).toBeVisible();
  await page.getByRole('link', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/login$/);

  await signIn(page, 'my very own password');
  await expect(page.getByRole('heading', { name: /^(Welcome to Tonic|Ready when you are)\.$/ })).toBeVisible();
  await page.goto('/profile');
  await page.getByLabel('Current password').fill('my very own password');
  await page.getByLabel('New password').fill('a changed password!');
  await page.getByRole('button', { name: 'Change password' }).click();
  await expect(page.getByText('Password changed. Your other devices are signed out.')).toBeVisible();
  await page.getByRole('button', { name: 'Sign out' }).first().click();

  await signIn(page, 'a changed password!');
  await expect(page.getByRole('heading', { name: /^(Welcome to Tonic|Ready when you are)\.$/ })).toBeVisible();

  // The link worked once.
  await page.goto(link);
  await page.getByLabel('New password').fill('somebody else here');
  await page.getByRole('button', { name: 'Set password' }).click();
  await expect(page.getByRole('alert')).toHaveText('This link has expired or was already used. Ask for a new one.');
});
