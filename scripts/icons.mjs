// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

// Renders the logo (scripts/icon.svg) to the favicon and app icons in apps/web/public, and
// scripts/banner.html to docs/banner.png for the README. Run by hand after changing either
// (`node scripts/icons.mjs`, needs `pnpm exec playwright install chromium`); the outputs are committed.
import { chromium } from '@playwright/test';
import { copyFileSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const svg = readFileSync(join(here, 'icon.svg'), 'utf8');
const pub = join(here, '../apps/web/public');
// `square` drops the rounded corners for platforms that cut their own shape; `zoom` shrinks the
// mark into the maskable safe zone (a circle of radius 205 around the centre).
const icons = [
  { file: 'icons/icon-192.png', size: 192 },
  { file: 'icons/icon-512.png', size: 512 },
  { file: 'icons/icon-maskable-512.png', size: 512, square: true, zoom: 0.8 },
  { file: 'icons/apple-touch-icon.png', size: 180, square: true, zoom: 0.9 },
];

copyFileSync(join(here, 'icon.svg'), join(pub, 'favicon.svg'));
const browser = await chromium.launch();
for (const { file, size, square = false, zoom = 1 } of icons) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<body style="margin:0;background:transparent">${svg}</body>`);
  await page.locator('svg').evaluate(
    (el, { size, square, zoom }) => {
      el.setAttribute('width', size);
      el.setAttribute('height', size);
      if (square) el.querySelectorAll('.tile').forEach((r) => r.setAttribute('rx', '0'));
      el.querySelector('#mark').setAttribute('transform', `translate(256 256) scale(${zoom}) translate(-256 -256)`);
    },
    { size, square, zoom },
  );
  await page.screenshot({ path: join(pub, file), omitBackground: true });
}
const banner = await browser.newPage({ viewport: { width: 860, height: 300 }, deviceScaleFactor: 2 });
await banner.goto(pathToFileURL(join(here, 'banner.html')).href);
await banner.evaluate('document.fonts.ready');
await banner.locator('.banner').screenshot({ path: join(here, '../docs/banner.png'), omitBackground: true });
await browser.close();
