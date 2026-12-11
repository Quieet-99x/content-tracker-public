import { Hono } from 'hono';
import { cors } from 'hono/cors';
import type { Env } from './env';
import { handleScheduledCron } from './jobs/scheduled';
import { analyticsRouter } from './routes/analytics';
import { brandsRouter } from './routes/brands';
import { syncRouter } from './routes/sync';
import { webhooksRouter } from './routes/webhooks';

const app = new Hono<{ Bindings: Env }>();

app.use(
  '/api/*',
  cors({
    origin: '*',
    allowMethods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization', 'X-API-Key'],
  }),
);

// Optional Phase 1 API key protection when ADMIN_API_KEY secret is configured
app.use('/api/*', async (c, next) => {
  const configuredKey = c.env.ADMIN_API_KEY?.trim();
  if (!configuredKey) {
    return next();
  }
  const path = c.req.path;
  if (path === '/api/health' || path.startsWith('/api/webhooks/')) {
    return next();
  }
  const providedKey =
    c.req.header('X-API-Key') ||
    c.req.header('Authorization')?.replace(/^Bearer\s+/i, '');
  if (providedKey !== configuredKey) {
    return c.json({ error: 'Unauthorized: invalid API key' }, 401);
  }
  return next();
});

app.get('/api/health', (c) =>
  c.json({
    ok: true,
    service: 'tiktok-analytics-api',
    timestamp: new Date().toISOString(),
  }),
);

app.route('/api/brands', brandsRouter);
app.route('/api/sync', syncRouter);
app.route('/api/webhooks', webhooksRouter);
app.route('/api/analytics', analyticsRouter);

app.notFound((c) => {
  if (!c.req.path.startsWith('/api/') && c.env.ASSETS) {
    return c.env.ASSETS.fetch(c.req.raw);
  }
  return c.json({ error: 'Not found' }, 404);
});

app.onError((err, c) => {
  console.error('[api] Unhandled error:', err);
  return c.json(
    { error: err instanceof Error ? err.message : 'Internal server error' },
    500,
  );
});

export default {
  fetch: app.fetch,
  scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil(handleScheduledCron(controller, env));
  },
};
