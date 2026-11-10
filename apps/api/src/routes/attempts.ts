import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import { AttemptBatchRequest, AttemptBatchResponse, AttemptListResponse, type AttemptRecord } from '@tonic/shared';
import { and, asc, eq, gt, inArray } from 'drizzle-orm';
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
      after: z.uuid().optional(),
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
    await db
      .insert(attempts)
      .values(batch.map((a) => ({ ...a, userId, clientTs: new Date(a.clientTs) })))
      .onConflictDoNothing({ target: attempts.id });
    const owned = await db
      .select({ id: attempts.id })
      .from(attempts)
      .where(and(eq(attempts.userId, userId), inArray(attempts.id, batch.map((a) => a.id))));
    const ids = new Set(owned.map((r) => r.id));
    return c.json({ accepted: batch.map((a) => a.id).filter((id) => ids.has(id)) }, 200);
  });

  app.openapi(listRoute, async (c) => {
    const userId = c.get('userId');
    const { after, limit } = c.req.valid('query');
    const rows = await db
      .select()
      .from(attempts)
      .where(and(eq(attempts.userId, userId), after ? gt(attempts.id, after) : undefined))
      .orderBy(asc(attempts.id))
      .limit(limit);
    return c.json(
      { attempts: rows.map(toRecord), next: rows.length === limit ? rows[rows.length - 1]!.id : null },
      200,
    );
  });

  return app;
}
