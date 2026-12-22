// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { count, eq, sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { createUser, passwordToken, resetPassword } from '../src/auth.js';
import { attempts, passkey, user, verification } from '../src/db/schema.js';
import { makeTestApp, TEST_PASSWORD } from './helpers.js';

let ip = 0;
const signInReq = (app: Awaited<ReturnType<typeof makeTestApp>>['app'], email: string, password: string) =>
  app.request('/api/auth/sign-in/email', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.2.0.${++ip}` }, // rate-limit memory is shared across test apps
    body: JSON.stringify({ email, password }),
  });

describe('auth', () => {
  it('public sign-up is rejected', async () => {
    const { app, db } = await makeTestApp();
    const res = await app.request('/api/auth/sign-up/email', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'x@test.local', name: 'x', password: TEST_PASSWORD }),
    });
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.status).toBeLessThan(500);
    expect((await db.select({ n: count() }).from(user))[0]!.n).toBe(0);
  });

  it('created user can sign in', async () => {
    const { app, signIn } = await makeTestApp();
    const headers = await signIn('a@test.local');
    expect(headers.cookie).toContain('session_token');
    expect((await app.request('/api/attempts', { headers })).status).toBe(200);
  });

  it('sign-in hands the session to the cookie only, never to a header a script can read', async () => {
    const { app, auth } = await makeTestApp();
    await createUser(auth, { email: 'a@test.local', name: 'a', password: TEST_PASSWORD });
    const res = await signInReq(app, 'a@test.local', TEST_PASSWORD);
    expect(res.headers.getSetCookie().join()).toMatch(/session_token=.*HttpOnly/);
    expect(res.headers.get('set-auth-token')).toBeNull();
  });

  it('a body over 64 KB is refused, with or without a length', async () => {
    const { app } = await makeTestApp();
    const body = JSON.stringify({ email: 'a@test.local', password: 'x'.repeat(64 * 1024) });
    const post = (extra: RequestInit) =>
      app.request('/api/auth/sign-in/email', { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.2.1.${++ip}` }, ...extra });
    expect((await post({ body, headers: { 'content-type': 'application/json', 'content-length': String(body.length) } })).status).toBe(413);
    // Chunked, as a client that hides the size would send it.
    expect((await post({ body: new Blob([body]).stream(), duplex: 'half' } as RequestInit)).status).toBe(413);
  });

  it('reset password', async () => {
    const { app, auth } = await makeTestApp();
    await createUser(auth, { email: 'a@test.local', name: 'a', password: TEST_PASSWORD });
    await resetPassword(auth, 'a@test.local', 'a brand new password');
    expect((await signInReq(app, 'a@test.local', TEST_PASSWORD)).status).toBe(401);
    expect((await signInReq(app, 'a@test.local', 'a brand new password')).status).toBe(200);
    await expect(resetPassword(auth, 'nobody@test.local', 'a brand new password')).rejects.toThrow(/unknown user/);
  });

  it('duplicate email rejected', async () => {
    const { auth } = await makeTestApp();
    await createUser(auth, { email: 'a@test.local', name: 'a', password: TEST_PASSWORD });
    await expect(createUser(auth, { email: 'A@test.local', name: 'a', password: TEST_PASSWORD })).rejects.toThrow(/already exists/);
  });

  it('short password rejected', async () => {
    const { auth, db } = await makeTestApp();
    await expect(createUser(auth, { email: 'a@test.local', name: 'a', password: 'short' })).rejects.toThrow(/at least 12/);
    expect((await db.select({ n: count() }).from(user))[0]!.n).toBe(0);
  });
});

describe('password links', () => {
  const setPassword = (app: Awaited<ReturnType<typeof makeTestApp>>['app'], token: string, newPassword: string) =>
    app.request('/api/auth/reset-password', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ token, newPassword }),
    });

  it('a link sets the password once, and lasts 7 days', async () => {
    const { app, auth, db } = await makeTestApp();
    const u = await createUser(auth, { email: 'a@test.local', name: 'a', password: TEST_PASSWORD });
    const token = await passwordToken(auth, u.id);
    const [row] = await db.select().from(verification);
    const days = (row!.expiresAt.getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(6.99);
    expect(days).toBeLessThanOrEqual(7);
    expect((await setPassword(app, token, 'short')).status).toBe(400);
    expect((await setPassword(app, token, 'my own password')).status).toBe(200);
    expect((await signInReq(app, 'a@test.local', 'my own password')).status).toBe(200);
    expect((await setPassword(app, token, 'someone else now')).status).toBe(400);
  });

  it('a newer link replaces the older one', async () => {
    const { app, auth } = await makeTestApp();
    const u = await createUser(auth, { email: 'a@test.local', name: 'a', password: TEST_PASSWORD });
    const old = await passwordToken(auth, u.id);
    const token = await passwordToken(auth, u.id);
    expect((await setPassword(app, old, 'my own password')).status).toBe(400);
    expect((await setPassword(app, token, 'my own password')).status).toBe(200);
  });

  it('only the link sets a password: asking for a reset by email stays off', async () => {
    const { app } = await makeTestApp();
    const res = await app.request('/api/auth/request-password-reset', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'a@test.local' }),
    });
    expect(res.status).toBe(400);
  });

  it('a signed-in user changes their password with the current one', async () => {
    const { app, signIn } = await makeTestApp();
    const headers = await signIn('a@test.local');
    const change = (currentPassword: string) =>
      app.request('/api/auth/change-password', { method: 'POST', headers, body: JSON.stringify({ currentPassword, newPassword: 'a changed password', revokeOtherSessions: true }) });
    expect((await change('not my password!')).status).toBe(400);
    expect((await change(TEST_PASSWORD)).status).toBe(200);
    expect((await signInReq(app, 'a@test.local', 'a changed password')).status).toBe(200);
  });
});

describe('passkeys', () => {
  it('signed-in user gets registration options for this site', async () => {
    const { app, signIn } = await makeTestApp();
    const headers = await signIn('a@test.local');
    const res = await app.request('/api/auth/passkey/generate-register-options', { headers });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { challenge: string; rp: { id: string; name: string } };
    expect(body.challenge).toEqual(expect.any(String));
    expect(body.rp).toEqual({ id: 'localhost', name: 'Tonic' });
  });

  it('signed out cannot start registering a passkey (sign-up stays closed)', async () => {
    const { app, db } = await makeTestApp();
    expect((await app.request('/api/auth/passkey/generate-register-options')).status).toBe(401);
    const verify = await app.request('/api/auth/passkey/verify-registration', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ response: {} }),
    });
    expect(verify.status).toBe(401);
    expect((await db.select({ n: count() }).from(user))[0]!.n).toBe(0);
    expect((await db.select({ n: count() }).from(passkey))[0]!.n).toBe(0);
  });

  it("deleting a user deletes their passkeys and answers", async () => {
    const { auth, db } = await makeTestApp();
    const u = await createUser(auth, { email: 'a@test.local', name: 'a', password: TEST_PASSWORD });
    await db.insert(passkey).values({
      id: 'pk1', publicKey: 'k', userId: u.id, credentialID: 'c', counter: 0, deviceType: 'singleDevice', backedUp: false,
    });
    await db.insert(attempts).values({
      id: '018f0000-0000-7000-8000-000000000001', userId: u.id, skillIds: ['s'], templateId: 't', contentVersion: 'c', generatorVersion: 1, seed: 1, params: {},
      key: 'C:major', timbre: 'piano', answer: '1', correct: true, latencyMs: 1, clientTs: new Date(),
    });
    expect((await db.select({ n: count() }).from(passkey))[0]!.n).toBe(1);
    await db.delete(user).where(eq(user.id, u.id));
    expect((await db.select({ n: count() }).from(passkey))[0]!.n).toBe(0);
    expect((await db.select({ n: count() }).from(attempts))[0]!.n).toBe(0);
  });

  it('reset-password removes the account passkeys', async () => {
    const { auth, db } = await makeTestApp();
    const u = await createUser(auth, { email: 'a@test.local', name: 'a', password: TEST_PASSWORD });
    await db.insert(passkey).values({
      id: 'pk1', publicKey: 'k', userId: u.id, credentialID: 'c', counter: 0, deviceType: 'singleDevice', backedUp: false,
    });
    await resetPassword(auth, 'a@test.local', 'a brand new password');
    expect((await db.select({ n: count() }).from(passkey))[0]!.n).toBe(0);
  });

  it('migrate leaves no table without code behind it', async () => {
    const { db } = await makeTestApp();
    // An array from PGlite's rows or postgres.js's result alike.
    const res = await db.execute(sql`select table_name from information_schema.tables where table_schema = 'public' order by 1`);
    const rows = (Array.isArray(res) ? res : (res as { rows: unknown[] }).rows) as { table_name: string }[];
    expect(rows.map((r) => r.table_name)).toEqual(['account', 'attempts', 'passkey', 'session', 'songs', 'user', 'verification']);
  });

  it('migrate creates the passkey table', async () => {
    const { db } = await makeTestApp();
    await expect(db.execute(sql`select id, user_id, credential_id, public_key, counter, aaguid from passkey`)).resolves.toBeDefined();
  });
});

describe('rate limiting', () => {
  it('limits per client IP, not globally', async () => {
    const { app } = await makeTestApp();
    const attempt = (ip: string) =>
      app.request('/api/auth/sign-in/email', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
        body: JSON.stringify({ email: 'nobody@test.local', password: 'wrong password!!' }),
      });
    const statuses: number[] = [];
    for (let i = 0; i < 5; i++) statuses.push((await attempt('10.0.0.1')).status);
    expect(statuses).toContain(429);
    expect((await attempt('10.0.0.2')).status).toBe(401);
  });

  it('limits passkey sign-in options to 3 per 10 seconds', async () => {
    const { app } = await makeTestApp();
    const opts = () => app.request('/api/auth/passkey/generate-authenticate-options', { headers: { 'x-forwarded-for': '10.0.0.9' } });
    const statuses: number[] = [];
    for (let i = 0; i < 4; i++) statuses.push((await opts()).status);
    expect(statuses.slice(0, 3)).toEqual([200, 200, 200]);
    expect(statuses[3]).toBe(429);
  });
});
