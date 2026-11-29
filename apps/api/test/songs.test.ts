// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { describe, expect, it } from 'vitest';
import { songs } from '../src/db/schema.js';
import { makeTestApp } from './helpers.js';

const FP = 'a'.repeat(64);
const body = (over: Record<string, unknown> = {}) => ({ title: 'Song', verifiedKey: 'A:minor', updatedAt: '2026-01-01T00:00:00.000Z', ...over });

async function setup() {
  const t = await makeTestApp();
  const known = new Map<string, Promise<Record<string, string>>>();
  const signIn = (u: string) => known.get(u) ?? known.set(u, t.signIn(`${u}@test.local`)).get(u)!;
  const put = async (u: string, b: unknown, fp = FP) =>
    t.app.request(`/api/songs/${fp}`, { method: 'PUT', headers: await signIn(u), body: typeof b === 'string' ? b : JSON.stringify(b) });
  const list = async (u: string) => (await (await t.app.request('/api/songs', { headers: await signIn(u) })).json()) as { songs: unknown[] };
  const del = async (u: string, fp = FP) => t.app.request(`/api/songs/${fp}`, { method: 'DELETE', headers: await signIn(u) });
  return { ...t, put, list, del };
}

describe('songs api', () => {
  it('requires a session', async () => {
    const { app } = await setup();
    const res = await Promise.all([
      app.request('/api/songs'),
      app.request(`/api/songs/${FP}`, { method: 'PUT', body: JSON.stringify(body()) }),
      app.request(`/api/songs/${FP}`, { method: 'DELETE' }),
    ]);
    expect(res.map((r) => r.status)).toEqual([401, 401, 401]);
  });

  it('stores only fingerprint, title and verified key, per user', async () => {
    const { put, list, db } = await setup();
    const res = await put('A', body({ title: '  Song  ' }));
    expect(res.status).toBe(200);
    const stored = { fingerprint: FP, title: 'Song', verifiedKey: 'A:minor', updatedAt: '2026-01-01T00:00:00.000Z' };
    expect(await res.json()).toEqual(stored);
    expect(await list('A')).toEqual({ songs: [stored] });
    expect(await list('B')).toEqual({ songs: [] });
    expect(Object.keys((await db.select().from(songs))[0]!).sort()).toEqual(['fingerprint', 'title', 'updatedAt', 'userId', 'verifiedKey']);
  });

  it('keeps a modal verified key (Mixolydian, Dorian) as sent', async () => {
    const { put, list } = await setup();
    for (const [k, at] of [['G:mixolydian', '2026-01-02'], ['D:dorian', '2026-01-03']] as const) {
      const res = await put('A', body({ verifiedKey: k, updatedAt: `${at}T00:00:00.000Z` }));
      expect(await res.json()).toMatchObject({ verifiedKey: k });
      expect((await list('A')).songs[0]).toMatchObject({ verifiedKey: k });
    }
  });

  it('keeps the newest change, and answers an older one with the stored row', async () => {
    const { put, list } = await setup();
    await put('A', body({ title: 'Phone', updatedAt: '2026-01-02T00:00:00.000Z' }));
    const older = await put('A', body({ title: 'Laptop', verifiedKey: null, updatedAt: '2026-01-01T00:00:00.000Z' }));
    expect(older.status).toBe(200);
    expect(await older.json()).toMatchObject({ title: 'Phone', verifiedKey: 'A:minor' });
    await put('A', body({ title: 'Laptop', verifiedKey: null, updatedAt: '2026-01-03T00:00:00.000Z' }));
    expect(await list('A')).toEqual({ songs: [{ fingerprint: FP, title: 'Laptop', verifiedKey: null, updatedAt: '2026-01-03T00:00:00.000Z' }] });
  });

  it("can't change or delete another user's song", async () => {
    const { put, del, list } = await setup();
    await put('A', body());
    await put('B', body({ title: 'Mine', updatedAt: '2026-02-01T00:00:00.000Z' }));
    expect((await del('B')).status).toBe(204);
    expect(await list('A')).toEqual({ songs: [expect.objectContaining({ title: 'Song' })] });
  });

  it('pulls a stamp far in the future back to now', async () => {
    const { put } = await setup();
    const res = (await (await put('A', body({ updatedAt: '2099-01-01T00:00:00.000Z' }))).json()) as { updatedAt: string };
    expect(Date.parse(res.updatedAt)).toBeLessThanOrEqual(Date.now());
    const near = new Date(Date.now() + 60_000).toISOString(); // within the 5-minute allowance: kept
    expect(await (await put('A', body({ updatedAt: near }))).json()).toMatchObject({ updatedAt: near });
  });

  it('rejects anything that is not a song', async () => {
    const { put, list } = await setup();
    const bad = [
      [body(), 'abc'],
      [body(), 'A'.repeat(64)],
      [body({ title: 'x'.repeat(101) }), FP],
      [body({ title: '   ' }), FP],
      [body({ verifiedKey: 'H:minor' }), FP],
      [body({ verifiedKey: 'A:lydian' }), FP],
      [body({ updatedAt: 'yesterday' }), FP],
      [body({ peaks: [1, 2] }), FP],
      [{ title: 'x' }, FP],
    ] as const;
    for (const [b, fp] of bad) expect((await put('A', b, fp)).status, JSON.stringify(b)).toBe(400);
    expect((await put('A', body({ title: 'x'.repeat(100), pad: 'y'.repeat(1000) }))).status).toBe(413);
    expect(await list('A')).toEqual({ songs: [] });
  });

  it('deletes', async () => {
    const { put, del, list } = await setup();
    await put('A', body());
    expect((await del('A')).status).toBe(204);
    expect((await del('A')).status).toBe(204);
    expect(await list('A')).toEqual({ songs: [] });
  });
});
