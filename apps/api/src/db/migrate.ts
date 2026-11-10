import { fileURLToPath } from 'node:url';
import { migrate as migrator } from 'drizzle-orm/pglite/migrator';
import type { Db } from './client.js';

const migrationsFolder = fileURLToPath(new URL('../../drizzle', import.meta.url));

// Both drivers share the same migrator logic; the pglite migrator only needs db.dialect/session.
export async function migrate(db: Db): Promise<void> {
  await migrator(db as unknown as Parameters<typeof migrator>[0], { migrationsFolder });
}
