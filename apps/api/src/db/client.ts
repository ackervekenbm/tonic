// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { PGlite } from '@electric-sql/pglite';
import { drizzle as drizzlePglite } from 'drizzle-orm/pglite';
import type { PgDatabase } from 'drizzle-orm/pg-core';
import { drizzle as drizzlePg } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema.js';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Db = PgDatabase<any, typeof schema>;

export function createDb(url: string): { db: Db; close(): Promise<void> } {
  // shortcut: PGlite only for tests/local dev (no Docker locally); production always uses postgres://
  if (url.startsWith('pglite://')) {
    const dir = url.slice('pglite://'.length);
    const client = new PGlite(dir === 'memory' ? undefined : dir);
    return { db: drizzlePglite(client, { schema }), close: () => client.close() };
  }
  const client = postgres(url, { connect_timeout: 5 });
  return { db: drizzlePg(client, { schema }), close: () => client.end() };
}
