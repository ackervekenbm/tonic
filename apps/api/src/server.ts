import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import pino from 'pino';
import { createAuth, toAuthPort } from './auth.js';
import { createApp } from './app.js';
import { createDb } from './db/client.js';
import { migrate } from './db/migrate.js';

const logger = pino();
const { DATABASE_URL, BETTER_AUTH_SECRET, BASE_URL = 'http://localhost:8080', PORT = '8080', STATIC_DIR = '../web/dist' } = process.env;
if (!DATABASE_URL || !BETTER_AUTH_SECRET || BETTER_AUTH_SECRET.length < 32) {
  logger.fatal('DATABASE_URL and BETTER_AUTH_SECRET (>= 32 chars) are required');
  process.exit(1);
}

const { db, close } = createDb(DATABASE_URL);
await migrate(db);
const auth = createAuth(db, { baseURL: BASE_URL, secret: BETTER_AUTH_SECRET });
const app = createApp({ db, auth: toAuthPort(auth), logger });

app.use('*', async (c, next) => {
  await next();
  const p = c.req.path;
  if (p.startsWith('/assets/')) c.header('Cache-Control', 'public, max-age=31536000, immutable');
  else if (!p.startsWith('/api/') && p !== '/healthz') c.header('Cache-Control', 'no-cache');
});
app.use('*', serveStatic({ root: STATIC_DIR }));
// SPA fallback: unknown non-API GETs get index.html.
app.get('*', (c, next) => (c.req.path.startsWith('/api/') ? next() : serveStatic({ root: STATIC_DIR, path: 'index.html' })(c, next)));

const server = serve({ fetch: app.fetch, port: Number(PORT) }, (info) => logger.info({ port: info.port }, 'listening'));

process.once('SIGTERM', () => {
  logger.info('shutting down');
  server.close(() => void close().then(() => process.exit(0)));
});
