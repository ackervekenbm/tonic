// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

// Regenerates the README screenshots in docs/screenshots/ with a made-up learner, in a temporary database:
//   pnpm build && node scripts/screenshots.mjs
/* global fetch, localStorage, URL */
import { execFileSync, spawn } from 'node:child_process';
import console from 'node:console';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium } from '@playwright/test';

const root = resolve(import.meta.dirname, '..');
const out = join(root, 'docs/screenshots');
const APP = 'http://localhost:4174';
const USER = { email: 'robin@tonic.test', name: 'Robin', password: 'demo-password-123' };
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const DESKTOP = { viewport: { width: 1200, height: 860 } };

// [lesson, skill, exercise, days ago of: test, re-test 1, re-test 2]. Fewer days: not that far yet.
const DONE = [
  ['nk-keyboard', 'notes.naturals', 'name-naturals', [11, 10, 7]],
  ['nk-accidentals', 'notes.accidentals', 'name-accidentals', [9, 8, 5]],
  ['nk-higher-lower', 'pitch.direction', 'compare-wide', [8, 7, 4]],
  ['nk-steps', 'step.half', 'step-size', [6, 5, 2]],
  ['home-1-vs-5', 'home.1-vs-5', 'deg-1-5-major', [4, 3, 0]],
  ['home-1-3-5', 'degree.3.major', 'deg-1-3-5-major', [1]],
];
let n = 0;
const run = (lesson, skill, templateId, runKind, daysAgo, size, right = size) => {
  const id = `demo-${n}`;
  return Array.from({ length: size }, (_, i) => ({
    id: `018f0000-0000-7000-8000-${String(n++).padStart(12, '0')}`,
    skillIds: [skill],
    templateId,
    contentVersion: 'abcdefabcdef',
    generatorVersion: 1,
    seed: n,
    params: { run: id, runKind, lesson, runSize: size },
    key: ['C:major', 'G:major', 'D:major', 'F:major', 'A:major'][i % 5],
    timbre: ['piano', 'synth'][i % 2],
    answer: '1',
    correct: i < right,
    selfGrade: null,
    latencyMs: 1800,
    clientTs: new Date(Date.now() - daysAgo * 86_400_000 - 3_600_000 + n * 1000).toISOString(),
  }));
};
const attempts = [
  ...DONE.flatMap(([lesson, skill, template, days]) => [
    ...run(lesson, skill, template, 'practice', days[0], 10, 9),
    ...days.map((d, i) => run(lesson, skill, template, i ? 'retest' : 'test', d, i ? 10 : 20, i ? 10 : 19)).flat(),
  ]),
  ...run('home-major-scale', 'degree.2.major', 'deg-major-scale', 'practice', 0, 10, 7),
];

const dir = mkdtempSync(join(tmpdir(), 'tonic-shots-'));
const env = {
  PATH: process.env.PATH,
  DATABASE_URL: `pglite://${dir}`,
  BETTER_AUTH_SECRET: 'demo-secret-demo-secret-demo-secret-0000',
  BASE_URL: APP,
  PORT: new URL(APP).port,
  STATIC_DIR: join(root, 'apps/web/dist'),
};
execFileSync('node', ['apps/api/dist/cli.js', 'create-user', '--email', USER.email, '--name', USER.name], { cwd: root, env: { ...env, TONIC_PASSWORD: USER.password }, stdio: 'inherit' });
const server = spawn('node', ['apps/api/dist/server.js'], { cwd: root, env, stdio: 'inherit' });

try {
  for (let i = 0; !(await fetch(`${APP}/healthz`).catch(() => null))?.ok; i++) {
    if (i === 100 || server.exitCode !== null) throw new Error('The app did not start. Run pnpm build first.');
    await sleep(200);
  }
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const first = await browser.newContext();
  const login = await first.newPage();
  await login.goto(`${APP}/login`);
  await login.getByLabel('Email').fill(USER.email);
  await login.getByLabel('Password').fill(USER.password);
  await login.getByRole('button', { name: 'Sign in', exact: true }).click();
  await login.getByRole('link', { name: 'Learn' }).first().waitFor();
  const sent = await login.evaluate(async (list) => {
    const res = await fetch('/api/attempts/batch', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ attempts: list }) });
    return `${res.status} ${res.ok ? '' : await res.text()}`;
  }, attempts);
  if (!sent.startsWith('200')) throw new Error(`The made-up answers were refused: ${sent}`);
  const { cookies } = await first.storageState();

  for (const [name, path, device, colorScheme, open, style = 'lime'] of [
    ['today-phone', '/', PHONE, 'light'],
    ['learn-phone', '/learn', PHONE, 'light'],
    ['practice-phone-dark', '/practice/home-1-3-5', PHONE, 'dark', startPractice],
    ['today-desktop', '/', DESKTOP, 'dark'],
    ['style-vinyl', '/', PHONE, 'light', undefined, 'vinyl'],
    ['style-vinyl-dark', '/learn', PHONE, 'dark', undefined, 'vinyl'],
    ['style-midnight', '/', PHONE, 'light', undefined, 'midnight'],
    ['style-midnight-dark', '/learn', PHONE, 'dark', undefined, 'midnight'],
  ]) {
    const context = await browser.newContext({ ...device, colorScheme, reducedMotion: 'reduce', timezoneId: 'Europe/Brussels' });
    await context.addCookies(cookies);
    await context.addInitScript((id) => localStorage.setItem('tonic.style', id), style);
    const page = await context.newPage();
    await page.goto(APP + path, { waitUntil: 'networkidle' });
    await sleep(1000);
    await open?.(page);
    await page.screenshot({ path: join(out, `${name}.png`) });
    console.log('wrote', `${name}.png`);
    await context.close();
  }
  await browser.close();
} finally {
  server.kill();
  rmSync(dir, { recursive: true, force: true });
}

/** Into a practice question, past the sound check that shows once per device. */
async function startPractice(page) {
  const gate = page.getByRole('button', { name: 'Tap to enable sound' }).first();
  const yes = page.getByRole('button', { name: 'Yes' });
  await gate.or(yes).first().waitFor();
  if (await gate.isVisible()) await gate.click();
  await yes.click();
  await page.getByRole('button', { name: 'Degree 1', exact: true }).waitFor();
  await sleep(6000);
}
