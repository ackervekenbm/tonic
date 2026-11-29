// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// SPDX-License-Identifier: PolyForm-Strict-1.0.0

import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import { AttemptBatchRequest, AttemptBatchResponse, AttemptListResponse, type AttemptRecord } from '@tonic/shared';
import { and, asc, eq, gt, inArray, sql } from 'drizzle-orm';
import type { Db } from '../db/client.js';
import { attempts } from '../db/schema.js';

export type Env = { Variables: { userId: string } };

const json = <T extends z.ZodType>(schema: T) => ({ content: { 'application/json': { schema } } });

const batchRoute = createRoute({
  method: 'post',
  path: '/api/attempts/batch',
  request: { body: { ...json(AttemptBatchRequest), required: true } },
  responses: { 200: { description: 'accepted ids', ...json(AttemptBatchResponse) } },
});

const listRoute = createRoute({
  method: 'get',
  path: '/api/attempts',
  request: {
    query: z.object({
      cursor: z.string().regex(/^\d{1,15}$/).optional(),
      limit: z.coerce.number().int().min(1).max(1000).default(500),
    }),
  },
  responses: { 200: { description: 'attempts page', ...json(AttemptListResponse) } },
});

const toRecord = (r: typeof attempts.$inferSelect): AttemptRecord => ({
  id: r.id,
  skillIds: r.skillIds,
  templateId: r.templateId,
  contentVersion: r.contentVersion,
  generatorVersion: r.generatorVersion,
  seed: r.seed,
  params: r.params,
  key: r.key,
  timbre: r.timbre,
  answer: r.answer,
  correct: r.correct,
  selfGrade: r.selfGrade as AttemptRecord['selfGrade'],
  latencyMs: r.latencyMs,
  clientTs: r.clientTs.toISOString(),
});

export function attemptsRoutes(db: Db) {
  const app = new OpenAPIHono<Env>();

  app.openapi(batchRoute, async (c) => {
    const userId = c.get('userId');
    const { attempts: batch } = c.req.valid('json');
    await db.transaction(async (tx) => {
      // Serialise a user's inserts so seq order equals commit order; otherwise a pull could pass a
      // lower seq that commits later.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${userId}))`);
      await tx
        .insert(attempts)
        .values(batch.map((a) => ({ ...a, userId, clientTs: new Date(a.clientTs) })))
        .onConflictDoNothing({ target: attempts.id });
    });
    const owned = await db
      .select({ id: attempts.id })
      .from(attempts)
      .where(and(eq(attempts.userId, userId), inArray(attempts.id, batch.map((a) => a.id))));
    const ids = new Set(owned.map((r) => r.id));
    return c.json({ accepted: batch.map((a) => a.id).filter((id) => ids.has(id)) }, 200);
  });

  app.openapi(listRoute, async (c) => {
    const userId = c.get('userId');
    const { cursor, limit } = c.req.valid('query');
    const rows = await db
      .select()
      .from(attempts)
      .where(and(eq(attempts.userId, userId), cursor ? gt(attempts.seq, Number(cursor)) : undefined))
      .orderBy(asc(attempts.seq))
      .limit(limit);
    return c.json(
      // next = position after this page (the input cursor when the page is empty).
      { attempts: rows.map(toRecord), next: rows.length ? String(rows[rows.length - 1]!.seq) : (cursor ?? null) },
      200,
    );
  });

  return app;
}
