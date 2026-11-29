// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { randomUUID } from 'node:crypto';
import pino from 'pino';
import postgres from 'postgres';
import { createApp } from '../src/app.js';
import { createAuth, createUser, toAuthPort } from '../src/auth.js';
import { createDb } from '../src/db/client.js';
import { migrate } from '../src/db/migrate.js';

export const TEST_PASSWORD = 'correct horse battery';
let n = 0;

// TEST_DATABASE_URL (CI: real Postgres) gets a fresh database per test app; default is in-memory PGlite.
async function testDbUrl(): Promise<string> {
  const base = process.env.TEST_DATABASE_URL;
  if (!base) return 'pglite://memory';
  const name = `tonic_test_${randomUUID().replaceAll('-', '')}`;
  const admin = postgres(base, { max: 1 });
  await admin.unsafe(`CREATE DATABASE ${name}`);
  await admin.end();
  const u = new URL(base);
  u.pathname = `/${name}`;
  return u.toString();
}

export async function makeTestApp() {
  const { db } = createDb(await testDbUrl());
  await migrate(db);
  const auth = createAuth(db, { baseURL: 'http://localhost', secret: 'test-secret-test-secret-test-secret-1234' });
  const app = createApp({ db, auth: toAuthPort(auth), logger: pino({ level: 'silent' }) });
  const json = { 'content-type': 'application/json' };
  // Creates the user, signs in, and returns request headers carrying the session cookie.
  const signIn = async (email: string) => {
    await createUser(auth, { email, name: email, password: TEST_PASSWORD });
    const res = await app.request('/api/auth/sign-in/email', {
      method: 'POST',
      headers: { ...json, 'x-forwarded-for': `10.1.0.${++n}` }, // rate-limit memory is shared across test apps
      body: JSON.stringify({ email, password: TEST_PASSWORD }),
    });
    const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
    return { ...json, cookie };
  };
  return { app, db, auth, signIn };
}
