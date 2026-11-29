// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { AttemptBatchResponse, AttemptRecord } from '@tonic/shared';
import { openDB } from 'idb';

export interface AttemptLog {
  add(a: AttemptRecord): Promise<void>;
  all(): Promise<AttemptRecord[]>;
  unsynced(limit: number): Promise<AttemptRecord[]>;
  markSynced(ids: string[]): Promise<void>;
  /** Park records the server rejects on their own, so they stop blocking the queue (never re-sent). */
  setAside(ids: string[], reason: string): Promise<void>;
  setAsideCount(): Promise<number>;
  unsyncedCount(): Promise<number>;
  /** Insert remote attempts that are missing locally, as synced. */
  merge(remote: AttemptRecord[]): Promise<void>;
  /** Server pull cursor (opaque), persisted with the log. */
  getCursor(): Promise<string | null>;
  setCursor(cursor: string): Promise<void>;
  subscribe(fn: () => void): () => void;
  close(): void;
}

// IndexedDB cannot index booleans, so the flag is 0 = unsynced | 1 = synced | 2 = set aside.
type Row = AttemptRecord & { synced: 0 | 1 | 2; rejectedReason?: string };
const STORE = 'attempts';
const META = 'meta';
const strip = ({ synced, rejectedReason, ...a }: Row): AttemptRecord => (void synced, void rejectedReason, a);

export async function openAttemptLog(name = 'tonic'): Promise<AttemptLog> {
  const db = await openDB(name, 1, {
    upgrade(db) {
      db.createObjectStore(STORE, { keyPath: 'id' }).createIndex('synced', 'synced');
      db.createObjectStore(META);
    },
  });
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((fn) => fn());

  return {
    async add(a) {
      // Validate here so a malformed record can never poison the outbox (the server rejects whole batches).
      await db.put(STORE, { ...AttemptRecord.parse(a), synced: 0 } satisfies Row);
      notify();
    },
    async all() {
      return ((await db.getAll(STORE)) as Row[]).map(strip);
    },
    async unsynced(limit) {
      return ((await db.getAllFromIndex(STORE, 'synced', 0, limit)) as Row[]).map(strip);
    },
    async markSynced(ids) {
      const tx = db.transaction(STORE, 'readwrite');
      for (const id of ids) {
        const row = (await tx.store.get(id)) as Row | undefined;
        if (row && !row.synced) await tx.store.put({ ...row, synced: 1 });
      }
      await tx.done;
    },
    async setAside(ids, reason) {
      const tx = db.transaction(STORE, 'readwrite');
      for (const id of ids) {
        const row = (await tx.store.get(id)) as Row | undefined;
        if (row && !row.synced) await tx.store.put({ ...row, synced: 2, rejectedReason: reason });
      }
      await tx.done;
      notify();
    },
    async setAsideCount() {
      return db.countFromIndex(STORE, 'synced', 2);
    },
    async unsyncedCount() {
      return db.countFromIndex(STORE, 'synced', 0);
    },
    async merge(remote) {
      const tx = db.transaction(STORE, 'readwrite');
      for (const a of remote) {
        if ((await tx.store.getKey(a.id)) === undefined) await tx.store.put({ ...a, synced: 1 } satisfies Row);
      }
      await tx.done;
      if (remote.length) notify();
    },
    async getCursor() {
      return ((await db.get(META, 'pullCursor')) as string | undefined) ?? null;
    },
    async setCursor(cursor) {
      await db.put(META, cursor, 'pullCursor');
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    close() {
      listeners.clear();
      db.close();
    },
  };
}

/** One log per account, so attempts can never be uploaded under, or shown to, another user. */
export const openUserLog = (userId: string) => openAttemptLog(`tonic-${userId}`);

export type FlushStatus = 'ok' | 'offline' | 'unauthorized';
const BATCH = 500;

export async function flushOutbox(
  log: AttemptLog,
  post: (batch: AttemptRecord[]) => Promise<Response>,
): Promise<{ sent: number; status: FlushStatus }> {
  let sent = 0;
  for (;;) {
    const batch = await log.unsynced(BATCH);
    if (!batch.length) return { sent, status: 'ok' };
    let res: Response;
    try {
      res = await post(batch);
    } catch {
      return { sent, status: 'offline' };
    }
    if (res.status === 401) return { sent, status: 'unauthorized' };
    if (res.status === 400 || res.status === 422) {
      // The server rejects a whole batch for one bad record: retry singly, set aside only the culprits.
      // shortcut: set-aside answers are never retried, so a proxy rejecting every body would park them all (kept on the device, counted on Profile); add a "retry" action if that ever happens.
      for (const a of batch) {
        let one: Response;
        try {
          one = await post([a]);
        } catch {
          return { sent, status: 'offline' };
        }
        if (one.status === 401) return { sent, status: 'unauthorized' };
        if (one.status === 400 || one.status === 422) {
          await log.setAside([a.id], `HTTP ${one.status}`);
        } else if (!one.ok) {
          return { sent, status: 'offline' };
        } else {
          const { accepted } = AttemptBatchResponse.parse(await one.json());
          await log.markSynced(accepted);
          sent += accepted.length;
          if (!accepted.includes(a.id)) return { sent, status: 'ok' }; // a 200 that didn't take it: stop, don't spin
        }
      }
      continue;
    }
    if (!res.ok) return { sent, status: 'offline' }; // 5xx / proxy errors: retry on the next trigger
    const { accepted } = AttemptBatchResponse.parse(await res.json());
    await log.markSynced(accepted);
    sent += accepted.length;
    // Rejected ids stay queued; stop instead of re-posting them in a loop.
    if (accepted.length < batch.length) return { sent, status: 'ok' };
  }
}
