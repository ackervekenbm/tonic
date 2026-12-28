// Copyright © 2026 Bram Van Den Ackerveken (https://github.com/ackervekenbm)
// All rights reserved.

import { OpenAPIHono } from '@hono/zod-openapi';
import { bodyLimit } from 'hono/body-limit';
import { sql } from 'drizzle-orm';
import type pino from 'pino';
import type { Db } from './db/client.js';
import { attemptsRoutes, type Env } from './routes/attempts.js';
import { songsRoutes } from './routes/songs.js';

export interface AuthPort {
  getSession(headers: Headers): Promise<{ user: { id: string } } | null>;
  handler(req: Request): Promise<Response>;
}

export function createApp(deps: { db: Db; auth: AuthPort; logger: pino.Logger }): OpenAPIHono<Env> {
  const { db, auth, logger } = deps;
  const app = new OpenAPIHono<Env>();

  // A page that frames the app could steer a signed-in user's clicks into it (clickjacking).
  app.use('*', async (c, next) => {
    await next();
    c.header('Content-Security-Policy', "frame-ancestors 'none'");
  });

  app.get('/healthz', async (c) => {
    try {
      await db.execute(sql`select 1`);
      return c.json({ ok: true });
    } catch (err) {
      logger.error({ err }, 'healthz failed');
      return c.json({ ok: false }, 503);
    }
  });

  // Anyone can post here, signed in or not: without a limit one request could fill the memory.
  app.use('/api/auth/*', bodyLimit({ maxSize: 64 * 1024, onError: (c) => c.json({ error: 'payload too large' }, 413) }));
  app.on(['GET', 'POST'], '/api/auth/*', (c) => auth.handler(c.req.raw));

  // Hono's /* also matches the bare /api/attempts.
  app.use('/api/attempts/*', bodyLimit({ maxSize: 1024 * 1024, onError: (c) => c.json({ error: 'payload too large' }, 413) }));
  // A song is three short fields: anything bigger is not one.
  app.use('/api/songs/*', bodyLimit({ maxSize: 1024, onError: (c) => c.json({ error: 'payload too large' }, 413) }));
  for (const path of ['/api/attempts/*', '/api/songs/*'])
    app.use(path, async (c, next) => {
      const session = await auth.getSession(c.req.raw.headers);
      // A tab still open for another user (someone else signed in since) must not read or write under this session.
      const asUser = c.req.header('x-tonic-user');
      if (!session || (asUser !== undefined && asUser !== session.user.id)) return c.json({ error: 'unauthorized' }, 401);
      c.set('userId', session.user.id);
      await next();
    });

  app.route('/', attemptsRoutes(db));
  app.route('/', songsRoutes(db));
  return app;
}
