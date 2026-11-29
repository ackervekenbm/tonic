// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

// Renders scripts/icon.svg to the PWA icons in apps/web/public/icons. Run by hand after changing
// the SVG (`node scripts/icons.mjs`, needs `pnpm exec playwright install chromium`); the PNGs are committed.
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const svg = readFileSync(join(here, 'icon.svg'), 'utf8');
const out = join(here, '../apps/web/public/icons');
// Plain icons zoom the mark to fill more of the tile; the maskable one keeps it in the safe zone.
const icons = [
  { file: 'icon-192.png', size: 192, zoom: 1.3 },
  { file: 'icon-512.png', size: 512, zoom: 1.3 },
  { file: 'icon-maskable-512.png', size: 512, zoom: 1 },
];

const browser = await chromium.launch();
for (const { file, size, zoom } of icons) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(
    `<body style="margin:0;background:#0b0b0d;overflow:hidden"><div style="width:${size}px;height:${size}px;transform:scale(${zoom})">${svg}</div></body>`,
  );
  await page.locator('svg').evaluate((el, s) => el.setAttribute('width', s) || el.setAttribute('height', s), size);
  await page.screenshot({ path: join(out, file) });
}
await browser.close();
