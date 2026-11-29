// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { count, eq, sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { createUser, resetPassword } from '../src/auth.js';
import { passkey, user } from '../src/db/schema.js';
import { makeTestApp, TEST_PASSWORD } from './helpers.js';

const signInReq = (app: Awaited<ReturnType<typeof makeTestApp>>['app'], email: string, password: string) =>
  app.request('/api/auth/sign-in/email', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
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

  it("deleting a user deletes their passkeys", async () => {
    const { auth, db } = await makeTestApp();
    const u = await createUser(auth, { email: 'a@test.local', name: 'a', password: TEST_PASSWORD });
    await db.insert(passkey).values({
      id: 'pk1', publicKey: 'k', userId: u.id, credentialID: 'c', counter: 0, deviceType: 'singleDevice', backedUp: false,
    });
    expect((await db.select({ n: count() }).from(passkey))[0]!.n).toBe(1);
    await db.delete(user).where(eq(user.id, u.id));
    expect((await db.select({ n: count() }).from(passkey))[0]!.n).toBe(0);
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
