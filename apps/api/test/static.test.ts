// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { Hono } from 'hono';
import { describe, expect, it } from 'vitest';
import { mountStatic } from '../src/static.js';

function setup() {
  const dir = mkdtempSync(join(tmpdir(), 'tonic-static-'));
  mkdirSync(join(dir, 'assets'));
  writeFileSync(join(dir, 'index.html'), '<html>idx</html>');
  writeFileSync(join(dir, 'assets', 'a.js'), 'a');
  for (const f of ['sw.js', 'registerSW.js', 'manifest.webmanifest', 'theme-init.js']) writeFileSync(join(dir, f), f);
  const app = new Hono();
  app.get('/api/x', (c) => c.json({ ok: true }));
  mountStatic(app, relative(process.cwd(), dir));
  return app;
}

describe('static', () => {
  it('caches real assets immutably', async () => {
    const res = await setup().request('/assets/a.js');
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
  });
  it('missing asset is 404 without immutable cache', async () => {
    const res = await setup().request('/assets/missing.js');
    expect(res.status).toBe(404);
    expect(res.headers.get('cache-control') ?? '').not.toContain('immutable');
  });
  it('missing sample is 404, not the SPA page', async () => {
    const res = await setup().request('/samples/piano/C9.mp3');
    expect(res.status).toBe(404);
    expect(await res.text()).not.toContain('idx');
  });
  it('SPA fallback serves index.html no-cache; api paths untouched', async () => {
    const app = setup();
    const res = await app.request('/some/route');
    expect(await res.text()).toBe('<html>idx</html>');
    expect(res.headers.get('cache-control')).toBe('no-cache');
    expect((await app.request('/api/x')).status).toBe(200);
    expect((await app.request('/api/nope')).status).toBe(404);
  });
  it('/ and /index.html are no-cache', async () => {
    const app = setup();
    for (const path of ['/', '/index.html']) {
      const res = await app.request(path);
      expect(res.status).toBe(200);
      expect(await res.text()).toBe('<html>idx</html>');
      expect(res.headers.get('cache-control')).toBe('no-cache');
    }
  });
  it('service worker, its registration, the manifest and theme-init are served no-cache', async () => {
    const app = setup();
    for (const f of ['sw.js', 'registerSW.js', 'manifest.webmanifest', 'theme-init.js']) {
      const res = await app.request(`/${f}`);
      expect(res.status).toBe(200);
      expect(await res.text()).toBe(f);
      expect(res.headers.get('cache-control')).toBe('no-cache');
    }
  });
  it('manifest is served with the web manifest content type', async () => {
    const res = await setup().request('/manifest.webmanifest');
    expect(res.headers.get('content-type')).toContain('application/manifest+json');
  });
});
