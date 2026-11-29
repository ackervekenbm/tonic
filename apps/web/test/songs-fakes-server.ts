// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { vi } from 'vitest';

type Row = { fingerprint: string; title: string; verifiedKey: string | null; updatedAt: string };

/** The songs API in memory, last writer wins like the real one; `fetch` is stubbed with it. `down` makes every call fail like offline. */
export function fakeSongsServer() {
  const rows = new Map<string, Row>();
  const calls: { method: string; url: string; body?: Record<string, unknown> }[] = [];
  const state = { down: false, status: 0 };
  const fetch = vi.fn(async (url: string, init: RequestInit = {}) => {
    const method = init.method ?? 'GET';
    const body = init.body ? (JSON.parse(init.body as string) as Record<string, unknown>) : undefined;
    calls.push({ method, url, body });
    if (state.down) throw new TypeError('Failed to fetch');
    if (state.status) return new Response(null, { status: state.status });
    const fp = url.split('/').pop()!;
    if (method === 'GET') return Response.json({ songs: [...rows.values()] });
    if (method === 'DELETE') return rows.delete(fp), new Response(null, { status: 204 });
    const b = body as Omit<Row, 'fingerprint'>;
    const old = rows.get(fp);
    if (!old || Date.parse(old.updatedAt) < Date.parse(b.updatedAt)) rows.set(fp, { fingerprint: fp, ...b });
    return Response.json(rows.get(fp));
  });
  vi.stubGlobal('fetch', fetch);
  return { rows, calls, state, fetch };
}
