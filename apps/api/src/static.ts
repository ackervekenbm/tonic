import { serveStatic } from '@hono/node-server/serve-static';
import type { Hono } from 'hono';

// Serves the web build plus SPA fallback. Missing /assets/* and /api/* stay 404.
// Hashed /assets/* are immutable; everything else (/, /index.html, sw, icons) revalidates, so a redeploy is picked up.
export function mountStatic(app: Hono<any>, root: string): void { // eslint-disable-line @typescript-eslint/no-explicit-any
  app.use('*', async (c, next) => {
    await next();
    if (c.res.status === 200)
      c.header('Cache-Control', c.req.path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache');
  });
  app.use('*', serveStatic({ root }));
  app.get('*', (c, next) => {
    const p = c.req.path;
    if (p.startsWith('/api/') || p.startsWith('/assets/') || p === '/healthz') return next();
    return serveStatic({ root, path: 'index.html' })(c, next);
  });
}
