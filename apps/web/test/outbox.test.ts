// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import type { AttemptRecord } from '@tonic/shared';
import { describe, expect, it, vi } from 'vitest';
import { flushOutbox, openAttemptLog, openUserLog } from '../src/sync/outbox';
import { pullAttempts } from '../src/sync/useSync';

let dbSeq = 0;
const freshLog = () => openAttemptLog(`test-${++dbSeq}`);

const id = (n: number) => `0190a000-0000-7000-8000-${n.toString(16).padStart(12, '0')}`;
const attempt = (n: number): AttemptRecord => ({
  id: id(n),
  skillIds: ['degree-id-1-5'],
  templateId: 'degree-id',
  contentVersion: '0123456789ab',
  generatorVersion: 1,
  seed: n,
  params: {},
  key: 'C',
  timbre: 'piano',
  answer: '5',
  correct: true,
  selfGrade: null,
  latencyMs: 800,
  clientTs: '2026-11-10T10:00:00.000Z',
});
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const ids = (as: AttemptRecord[]) => as.map((a) => a.id).sort();

describe('attempt log', () => {
  it('add then unsynced returns it', async () => {
    const log = await freshLog();
    await log.add(attempt(1));
    expect(await log.unsynced(10)).toEqual([attempt(1)]);
  });

  it('markSynced removes from unsynced but keeps in all', async () => {
    const log = await freshLog();
    await log.add(attempt(1));
    await log.add(attempt(2));
    await log.markSynced([id(1)]);
    expect(ids(await log.unsynced(10))).toEqual([id(2)]);
    expect(ids(await log.all())).toEqual([id(1), id(2)]);
  });

  it('merge inserts remote attempts as synced, no duplicates', async () => {
    const log = await freshLog();
    await log.add(attempt(1));
    await log.merge([attempt(1), attempt(2), attempt(2)]);
    expect(ids(await log.all())).toEqual([id(1), id(2)]);
    expect(ids(await log.unsynced(10))).toEqual([id(1)]); // local copy keeps its own sync state
  });

  it('notifies subscribers on add', async () => {
    const log = await freshLog();
    const fn = vi.fn();
    const off = log.subscribe(fn);
    await log.add(attempt(1));
    off();
    await log.add(attempt(2));
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe('flushOutbox', () => {
  it('flush sends and marks accepted only', async () => {
    const log = await freshLog();
    for (const n of [1, 2, 3]) await log.add(attempt(n));
    const post = vi.fn(async () => json({ accepted: [id(1), id(3)] }));
    expect(await flushOutbox(log, post)).toEqual({ sent: 2, status: 'ok' });
    expect(post).toHaveBeenCalledTimes(1);
    expect(ids(await log.unsynced(10))).toEqual([id(2)]);
  });

  it('flush sends batches of 500 until empty', async () => {
    const log = await freshLog();
    for (let n = 1; n <= 501; n++) await log.add(attempt(n));
    const post = vi.fn(async (batch: AttemptRecord[]) => json({ accepted: batch.map((a) => a.id) }));
    expect(await flushOutbox(log, post)).toEqual({ sent: 501, status: 'ok' });
    expect(post.mock.calls.map(([b]) => b.length)).toEqual([500, 1]);
  });

  it('flush keeps attempts when post fails', async () => {
    const log = await freshLog();
    await log.add(attempt(1));
    await log.add(attempt(2));
    const post = vi.fn(async (): Promise<Response> => {
      throw new TypeError('Failed to fetch');
    });
    expect(await flushOutbox(log, post)).toEqual({ sent: 0, status: 'offline' });
    expect(ids(await log.unsynced(10))).toEqual([id(1), id(2)]);
  });

  it('flush stops on 401 and keeps queue', async () => {
    const log = await freshLog();
    await log.add(attempt(1));
    const post = vi.fn(async () => json({ error: 'unauthorized' }, 401));
    expect(await flushOutbox(log, post)).toEqual({ sent: 0, status: 'unauthorized' });
    expect(post).toHaveBeenCalledTimes(1);
    expect(ids(await log.unsynced(10))).toEqual([id(1)]);
  });
});

describe('flushOutbox with a rejected batch', () => {
  const bad = id(2);
  const picky = vi.fn(async (batch: AttemptRecord[]) => {
    if (batch.length > 1 || batch[0]!.id === bad) return json({ error: 'invalid' }, 422);
    return json({ accepted: [batch[0]!.id] });
  });

  it('uploads the valid records and sets the rejected one aside, never re-sending it', async () => {
    const log = await freshLog();
    for (const n of [1, 2, 3]) await log.add(attempt(n));
    expect(await flushOutbox(log, picky)).toEqual({ sent: 2, status: 'ok' });
    expect(await log.setAsideCount()).toBe(1);
    expect(await log.unsynced(10)).toEqual([]);
    expect(ids(await log.all())).toEqual([id(1), id(2), id(3)]);
    const post = vi.fn(async () => json({ accepted: [] }));
    expect(await flushOutbox(log, post)).toEqual({ sent: 0, status: 'ok' });
    expect(post).not.toHaveBeenCalled();
  });

  it('stays offline on 503 with nothing set aside', async () => {
    const log = await freshLog();
    await log.add(attempt(1));
    expect(await flushOutbox(log, async () => json({}, 503))).toEqual({ sent: 0, status: 'offline' });
    expect(await log.setAsideCount()).toBe(0);
    expect(ids(await log.unsynced(10))).toEqual([id(1)]);
  });

  it('stays offline when a single retry hits a 503, setting nothing aside', async () => {
    const log = await freshLog();
    for (const n of [1, 2]) await log.add(attempt(n));
    const post = async (b: AttemptRecord[]) => json({}, b.length > 1 ? 422 : 503);
    expect(await flushOutbox(log, post)).toEqual({ sent: 0, status: 'offline' });
    expect(await log.setAsideCount()).toBe(0);
  });
});

describe('pullAttempts', () => {
  it('pages with the stored cursor and persists the returned one', async () => {
    const log = await freshLog();
    expect(await log.getCursor()).toBeNull();
    const full = Array.from({ length: 500 }, (_, i) => attempt(i + 1));
    const pages: Record<string, unknown> = {
      none: { attempts: full, next: '500' },
      '500': { attempts: [attempt(501)], next: '501' },
    };
    const urls: string[] = [];
    const fetchFn = vi.fn(async (url: string) => {
      urls.push(url);
      return json(pages[new URL(url, 'http://x').searchParams.get('cursor') ?? 'none']);
    });
    expect(await pullAttempts(log, fetchFn as unknown as typeof fetch)).toBe('ok');
    expect(urls).toEqual(['/api/attempts?limit=500', '/api/attempts?limit=500&cursor=500']);
    expect(await log.getCursor()).toBe('501');
    expect((await log.all()).length).toBe(501);
    expect(await log.unsynced(10)).toEqual([]);
  });

  it('reports unauthorized on 401', async () => {
    const log = await freshLog();
    const fetchFn = vi.fn(async () => json({ error: 'unauthorized' }, 401));
    expect(await pullAttempts(log, fetchFn as unknown as typeof fetch)).toBe('unauthorized');
  });
});

describe('per-user logs', () => {
  it("another user's log never sees or uploads the first user's attempts", async () => {
    const a = await openUserLog('user-a');
    await a.add(attempt(1));
    a.close(); // sign-out
    const b = await openUserLog('user-b');
    const post = vi.fn(async (batch: AttemptRecord[]) => json({ accepted: batch.map((x) => x.id) }));
    expect(await flushOutbox(b, post)).toEqual({ sent: 0, status: 'ok' });
    expect(post).not.toHaveBeenCalled();
    expect(await b.all()).toEqual([]);
    b.close();
    const again = await openUserLog('user-a');
    expect(ids(await again.unsynced(10))).toEqual([id(1)]);
  });
});
