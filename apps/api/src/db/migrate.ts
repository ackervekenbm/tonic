// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import type { PgliteDatabase } from 'drizzle-orm/pglite';
import { migrate as migratePglite } from 'drizzle-orm/pglite/migrator';
import type { PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import { migrate as migratePg } from 'drizzle-orm/postgres-js/migrator';
import type { Db } from './client.js';

// src/db/ in dev/tests, dist/ when bundled by tsup; both resolve to apps/api/drizzle.
const bundled = fileURLToPath(new URL('../drizzle', import.meta.url));
const migrationsFolder = existsSync(bundled) ? bundled : fileURLToPath(new URL('../../drizzle', import.meta.url));

export async function migrate(db: Db): Promise<void> {
  // createDb is the only producer of Db, so the $client check identifies the driver.
  const client = (db as { $client?: unknown }).$client;
  if (client instanceof PGlite) await migratePglite(db as PgliteDatabase<typeof import('./schema.js')>, { migrationsFolder });
  else await migratePg(db as PostgresJsDatabase<typeof import('./schema.js')>, { migrationsFolder });
}
