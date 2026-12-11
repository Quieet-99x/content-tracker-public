import { Hono } from 'hono';
import { getDb } from '../db';
import type { Env } from '../env';
import { handleApifyWebhook } from '../services/sync.service';

export const webhooksRouter = new Hono<{ Bindings: Env }>();

webhooksRouter.post('/apify', async (c) => {
  const secret = c.req.query('secret');
  const syncLogIdRaw = c.req.query('syncLogId');
  const igStageRaw = c.req.query('igStage');
  const igStage =
    igStageRaw === 'reels'
      ? ('reels' as const)
      : igStageRaw === 'profiles'
        ? ('profiles' as const)
        : undefined;

  if (!c.env.WEBHOOK_SECRET || secret !== c.env.WEBHOOK_SECRET) {
    return c.json({ error: 'Unauthorized webhook secret' }, 401);
  }

  const syncLogId = Number(syncLogIdRaw);
  if (!Number.isInteger(syncLogId) || syncLogId <= 0) {
    return c.json({ error: 'Missing or invalid syncLogId query param' }, 400);
  }

  const body = (await c.req.json()) as {
    eventType?: string;
    resource?: {
      id?: string;
      status?: string;
      statusMessage?: string;
      defaultDatasetId?: string;
    };
  };

  const db = getDb(c.env.DB);
  try {
    const result = await handleApifyWebhook(db, c.env, syncLogId, body, {
      igStage,
    });
    if (!result.found) {
      return c.json({ error: 'Sync log not found' }, 404);
    }
    return c.json({ ok: true, ...result });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return c.json({ error: message }, 500);
  }
});
