// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { defineConfig } from '@playwright/test';

export const PORT = 4173;
export const BASE_URL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: '.',
  globalSetup: './global-setup.ts',
  workers: 1,
  use: { baseURL: BASE_URL, launchOptions: { args: ['--autoplay-policy=no-user-gesture-required'] } },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
});
