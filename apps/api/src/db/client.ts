// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { drizzle as drizzlePglite } from 'drizzle-orm/pglite';
import type { PgDatabase } from 'drizzle-orm/pg-core';
import { drizzle as drizzlePg } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Db = PgDatabase<any, typeof schema>;

const running = (pid: number) => {
  try {
    process.kill(pid, 0); // signal 0 only asks whether it exists
    return true;
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === 'EPERM'; // exists, but is another user's
  }
};

/** PGlite is for one process at a time (a second one's writes are lost), so a folder in use is refused. Returns the release. */
function lockDir(dir: string): () => void {
  const lock = `${resolve(dir)}.lock`;
  mkdirSync(dirname(lock), { recursive: true });
  try {
    writeFileSync(lock, String(process.pid), { flag: 'wx' });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err;
    const pid = Number(readFileSync(lock, 'utf8'));
    // Our own pid is a leftover too: a container's pids repeat.
    if (pid && pid !== process.pid && running(pid))
      throw new Error(`${dir} is in use by another Tonic process (pid ${pid}): stop it first. If that isn't Tonic, delete ${lock}`, { cause: err });
    // shortcut: two processes taking over the same leftover at the same moment both get it; use an OS file lock if that ever happens
    writeFileSync(lock, String(process.pid));
  }
  return () => rmSync(lock, { force: true });
}

export function createDb(url: string): { db: Db; close(): Promise<void> } {
  // shortcut: PGlite only for tests/local dev (no Docker locally); production always uses postgres://
  if (url.startsWith('pglite://')) {
    const dir = url.slice('pglite://'.length);
    const release = dir === 'memory' ? () => {} : lockDir(dir);
    const client = new PGlite(dir === 'memory' ? undefined : dir);
    return { db: drizzlePglite(client, { schema }), close: () => client.close().finally(release) };
  }
  const client = postgres(url, { connect_timeout: 5 });
  return { db: drizzlePg(client, { schema }), close: () => client.end() };
}
