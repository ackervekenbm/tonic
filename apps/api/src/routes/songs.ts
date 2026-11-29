// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import { SongFingerprint, SongListResponse, SongMeta, SongPut } from '@tonic/shared';
import { and, eq, sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { songs } from '../db/schema.js';
import type { Env } from './attempts.js';

const json = <T extends z.ZodType>(schema: T) => ({ content: { 'application/json': { schema } } });
const params = z.object({ fingerprint: SongFingerprint });
// A device clock this far ahead would win every later edit, so its stamp is pulled back to now.
const MAX_AHEAD_MS = 5 * 60 * 1000;

const listRoute = createRoute({
  method: 'get',
  path: '/api/songs',
  responses: { 200: { description: "the user's songs", ...json(SongListResponse) } },
});
const putRoute = createRoute({
  method: 'put',
  path: '/api/songs/{fingerprint}',
  request: { params, body: { ...json(SongPut), required: true } },
  responses: { 200: { description: 'the stored song (the newer of the two)', ...json(SongMeta) } },
});
const deleteRoute = createRoute({
  method: 'delete',
  path: '/api/songs/{fingerprint}',
  request: { params },
  responses: { 204: { description: 'deleted (or never there)' } },
});

const toMeta = (r: typeof songs.$inferSelect): SongMeta => ({
  fingerprint: r.fingerprint,
  title: r.title,
  verifiedKey: r.verifiedKey,
  updatedAt: r.updatedAt.toISOString(),
});

export function songsRoutes(db: Db) {
  const app = new OpenAPIHono<Env>();
  const mine = (userId: string, fp: string) => and(eq(songs.userId, userId), eq(songs.fingerprint, fp));

  app.openapi(listRoute, async (c) => {
    const rows = await db.select().from(songs).where(eq(songs.userId, c.get('userId')));
    return c.json({ songs: rows.map(toMeta) }, 200);
  });

  app.openapi(putRoute, async (c) => {
    const userId = c.get('userId');
    const { fingerprint } = c.req.valid('param');
    const { title, verifiedKey, updatedAt } = c.req.valid('json');
    const now = Date.now();
    const at = new Date(updatedAt);
    const stamp = at.getTime() > now + MAX_AHEAD_MS ? new Date(now) : at;
    // Last writer wins by the learner's change time; an older or equal write leaves the row as it is.
    await db
      .insert(songs)
      .values({ userId, fingerprint, title, verifiedKey, updatedAt: stamp })
      .onConflictDoUpdate({
        target: [songs.userId, songs.fingerprint],
        set: { title, verifiedKey, updatedAt: stamp },
        setWhere: sql`${songs.updatedAt} < excluded.updated_at`,
      });
    const [row] = await db.select().from(songs).where(mine(userId, fingerprint));
    return c.json(toMeta(row!), 200);
  });

  app.openapi(deleteRoute, async (c) => {
    await db.delete(songs).where(mine(c.get('userId'), c.req.valid('param').fingerprint));
    return c.body(null, 204);
  });

  return app;
}
