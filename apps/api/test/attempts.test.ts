// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { count, eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { attempts, user } from '../src/db/schema.js';
import { makeTestApp } from './helpers.js';

// Distinct UUIDv7s whose lexical order equals index order.
const id = (n: number) => `01900000-0000-7000-8000-${String(n).padStart(12, '0')}`;
const attempt = (n: number) => ({
  id: id(n),
  skillIds: ['s1'],
  templateId: 't1',
  contentVersion: 'abcdef012345',
  generatorVersion: 1,
  seed: 4294967295,
  params: { a: 1 },
  key: 'C',
  timbre: 'piano',
  answer: '3',
  correct: true,
  selfGrade: null,
  latencyMs: 500,
  clientTs: '2026-01-01T00:00:00.000Z',
});

async function setup() {
  const t = await makeTestApp();
  const known = new Map<string, Promise<Record<string, string>>>();
  const signIn = (u: string) => known.get(u) ?? known.set(u, t.signIn(`${u}@test.local`)).get(u)!;
  const post = async (user: string, body: unknown) => {
    const headers = await signIn(user);
    return t.app.request('/api/attempts/batch', { method: 'POST', headers, body: JSON.stringify(body) });
  };
  const get = async (user: string, qs = '') => {
    const headers = await signIn(user);
    return t.app.request(`/api/attempts${qs}`, { headers });
  };
  return { ...t, post, get };
}

describe('api', () => {
  it('refuses to be shown inside another page, on sign-in answers too', async () => {
    const { app } = await makeTestApp();
    for (const path of ['/healthz', '/api/auth/get-session', '/api/attempts'])
      expect((await app.request(path)).headers.get('content-security-policy')).toBe("frame-ancestors 'none'");
  });
  it('healthz ok', async () => {
    const { app } = await setup();
    const res = await app.request('/healthz');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });

  it('rejects unauthenticated', async () => {
    const { app } = await setup();
    const a = await app.request('/api/attempts/batch', { method: 'POST', body: '{}' });
    const b = await app.request('/api/attempts');
    expect([a.status, b.status]).toEqual([401, 401]);
    expect(await a.json()).toEqual({ error: 'unauthorized' });
  });

  it('refuses attempts and songs requests made for another user than the session', async () => {
    const { app, db, signIn } = await makeTestApp();
    const [a, b] = [await signIn('a@test.local'), await signIn('b@test.local')];
    const ids = Object.fromEntries((await db.select().from(user)).map((u) => [u.email, u.id]));
    const fp = 'a'.repeat(64);
    const song = JSON.stringify({ title: 'Song', verifiedKey: null, updatedAt: '2026-01-01T00:00:00.000Z' });
    const calls = (headers: Record<string, string>) =>
      [
        ['/api/attempts/batch', { method: 'POST', headers, body: JSON.stringify({ attempts: [attempt(1)] }) }],
        ['/api/attempts', { headers }],
        [`/api/songs/${fp}`, { method: 'PUT', headers, body: song }],
        ['/api/songs', { headers }],
        [`/api/songs/${fp}`, { method: 'DELETE', headers }],
      ] as const;
    const statuses = async (headers: Record<string, string>) => {
      const out = [];
      for (const [path, init] of calls(headers)) out.push((await app.request(path, init)).status);
      return out;
    };
    expect(await statuses({ ...b, 'x-tonic-user': ids['a@test.local']! })).toEqual([401, 401, 401, 401, 401]);
    expect((await db.select({ n: count() }).from(attempts))[0]!.n).toBe(0);
    expect(await statuses({ ...a, 'x-tonic-user': ids['a@test.local']! })).toEqual([200, 200, 200, 200, 204]);
    expect(await statuses(b)).toEqual([200, 200, 200, 200, 204]); // a client from before the header
  });

  it('batch is idempotent', async () => {
    const { post, db } = await setup();
    const body = { attempts: [1, 2, 3].map(attempt) };
    for (let i = 0; i < 2; i++) {
      const res = await post('u1', body);
      expect(res.status).toBe(200);
      expect((await res.json()) as { accepted: string[] }).toEqual({ accepted: [id(1), id(2), id(3)] });
    }
    expect((await db.select({ n: count() }).from(attempts))[0]!.n).toBe(3);
  });

  it("does not accept another user's attempt id", async () => {
    const { post, get, db } = await setup();
    await post('A', { attempts: [attempt(1)] });
    const res = await post('B', { attempts: [attempt(1)] });
    expect(await res.json()).toEqual({ accepted: [] });
    const rows = await db.select().from(attempts);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.userId).toBe((await db.select().from(user).where(eq(user.email, 'a@test.local')))[0]!.id);
    expect(await (await get('B')).json()).toEqual({ attempts: [], next: null }); // no rows, no cursor given
  });

  it('list pages in upload order by an opaque cursor', async () => {
    const { post, get } = await setup();
    await post('u1', { attempts: [3, 1, 5, 2, 4].map(attempt) });
    type Page = { attempts: { id: string }[]; next: string | null };
    const p1 = (await (await get('u1', '?limit=2')).json()) as Page;
    expect(p1.attempts.map((a) => a.id)).toEqual([id(3), id(1)]);
    expect(typeof p1.next).toBe('string');
    const p2 = (await (await get('u1', `?limit=2&cursor=${p1.next}`)).json()) as Page;
    expect(p2.attempts.map((a) => a.id)).toEqual([id(5), id(2)]);
    const p3 = (await (await get('u1', `?limit=2&cursor=${p2.next}`)).json()) as Page;
    expect(p3.attempts.map((a) => a.id)).toEqual([id(4)]);
    expect(p3.attempts[0]).toEqual(attempt(4));
    // The cursor stays at the last row, so an empty page keeps the client's position.
    const p4 = (await (await get('u1', `?limit=2&cursor=${p3.next}`)).json()) as Page;
    expect(p4).toEqual({ attempts: [], next: p3.next });
    expect((await get('u1', '?cursor=abc')).status).toBe(400);
  });

  it('an older attempt uploaded after the cursor is returned on the next pull', async () => {
    const { post, get } = await setup();
    type Page = { attempts: { id: string }[]; next: string | null };
    await post('u1', { attempts: [attempt(10)] }); // laptop
    const first = (await (await get('u1')).json()) as Page;
    await post('u1', { attempts: [attempt(5)] }); // phone, recorded earlier, uploaded later
    const next = (await (await get('u1', `?cursor=${first.next}`)).json()) as Page;
    expect(next.attempts.map((a) => a.id)).toEqual([id(5)]);
  });

  it('rejects invalid body', async () => {
    const { post } = await setup();
    const many = Array.from({ length: 501 }, (_, i) => attempt(i + 1));
    expect((await post('u1', { attempts: many })).status).toBe(400);
    expect((await post('u1', { attempts: [{ ...attempt(1), seed: -1 }] })).status).toBe(400);
  });

  it('rejects bodies over 1 MB with 413', async () => {
    const { post } = await setup();
    expect((await post('u1', { attempts: [attempt(1)], pad: 'x'.repeat(1024 * 1024) })).status).toBe(413);
  });
});
