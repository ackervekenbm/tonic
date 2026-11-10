import { serveStatic } from '@hono/node-server/serve-static';
import type { Hono } from 'hono';

// Serves the web build plus SPA fallback. Missing /assets/* and /api/* stay 404.
export function mountStatic(app: Hono<any>, root: string): void { // eslint-disable-line @typescript-eslint/no-explicit-any
  app.use('/assets/*', async (c, next) => {
    await next();
    if (c.res.status === 200) c.header('Cache-Control', 'public, max-age=31536000, immutable');
  });
  app.use('*', serveStatic({ root }));
  app.get('*', (c, next) => {
    const p = c.req.path;
    if (p.startsWith('/api/') || p.startsWith('/assets/') || p === '/healthz') return next();
    c.header('Cache-Control', 'no-cache');
    return serveStatic({ root, path: 'index.html' })(c, next);
  });
}
