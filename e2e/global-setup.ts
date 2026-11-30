// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { BASE_URL, PORT } from './playwright.config';

export const USER = { email: 'e2e@tonic.test', name: 'E2E', password: 'e2e-password-123' };
// A second account, so each spec starts from an empty history.
export const OFFLINE_USER = { email: 'offline@tonic.test', name: 'Offline', password: USER.password };
export const LAYOUT_USER = { email: 'layout@tonic.test', name: 'Layout', password: USER.password };
export const DEGREE_USER = { email: 'degree@tonic.test', name: 'Degree', password: USER.password };

// PGlite is single-process: seed the user with the CLI first, then start the server on the same dir.
export default async function globalSetup() {
  const root = resolve(import.meta.dirname, '..');
  const dir = mkdtempSync(join(tmpdir(), 'tonic-e2e-'));
  const env = {
    ...process.env,
    DATABASE_URL: `pglite://${dir}`,
    BETTER_AUTH_SECRET: 'e2e-secret-e2e-secret-e2e-secret-0000',
    BASE_URL,
    PORT: String(PORT),
    STATIC_DIR: join(root, 'apps/web/dist'),
    TONIC_PASSWORD: USER.password,
  };
  for (const u of [USER, OFFLINE_USER, LAYOUT_USER, DEGREE_USER])
    execFileSync('node', ['apps/api/dist/cli.js', 'create-user', '--email', u.email, '--name', u.name], { cwd: root, env, stdio: 'inherit' });
  const server = spawn('node', ['apps/api/dist/server.js'], { cwd: root, env, stdio: 'inherit' });
  for (let i = 0; ; i++) {
    try {
      if ((await fetch(`${BASE_URL}/healthz`)).ok) break;
    } catch {
      /* not up yet */
    }
    if (i > 100) throw new Error('server did not start');
    await new Promise((r) => setTimeout(r, 200));
  }
  return () => {
    server.kill('SIGTERM');
    rmSync(dir, { recursive: true, force: true });
  };
}
