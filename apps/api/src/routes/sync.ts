import { Hono } from 'hono';
import { desc, eq, gte } from 'drizzle-orm';
import {
  round2,
  type PlatformFilter,
  type SyncQuota,
} from '@tiktok-workspace/shared';
import { getDb } from '../db';
import { brands, syncLogs } from '../db/schema';
import type { Env } from '../env';
import {
  getCostPer1k,
  getIgCostPer1kProfiles,
  runMockSync,
  syncMetaAdLabels,
  syncTikTokAdLabels,
  triggerApifySync,
} from '../services/sync.service';

export const syncRouter = new Hono<{ Bindings: Env }>();

const FREE_TIER_LIMIT_USD = 5.0;

function parsePlatformInput(raw: unknown): PlatformFilter {
  if (raw === 'tiktok' || raw === 'instagram') return raw;
  return 'all';
}

syncRouter.post('/trigger', async (c) => {
  const db = getDb(c.env.DB);
  let brandIds: number[] | undefined;
  let platform: PlatformFilter = 'all';

  try {
    const body = (await c.req.json()) as {
      platform?: PlatformFilter;
      brandIds?: number[];
    };
    platform = parsePlatformInput(body?.platform);
    if (Array.isArray(body?.brandIds) && body.brandIds.length > 0) {
      brandIds = body.brandIds
        .map(Number)
        .filter((n) => Number.isInteger(n) && n > 0);
    }
  } catch {
    // Empty body defaults to platform='all'
  }

  try {
    const result = await triggerApifySync(db, c.env, 'manual', {
      platform,
      brandIds,
    });
    return c.json(result, result.triggered ? 202 : 200);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return c.json({ error: message }, 502);
  }
});

syncRouter.post('/mock', async (c) => {
  const db = getDb(c.env.DB);
  let platform: PlatformFilter = 'all';

  try {
    const body = (await c.req.json()) as { platform?: PlatformFilter };
    platform = parsePlatformInput(body?.platform);
  } catch {
    // Empty body defaults to platform='all'
  }

  try {
    const result = await runMockSync(db, c.env, platform);
    return c.json({ ok: true, ...result }, 201);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return c.json({ error: message }, 500);
  }
});

syncRouter.post('/meta-ads', async (c) => {
  const db = getDb(c.env.DB);
  let brandIds: number[] | undefined;

  try {
    const body = (await c.req.json()) as { brandIds?: number[] };
    if (Array.isArray(body?.brandIds) && body.brandIds.length > 0) {
      brandIds = body.brandIds
        .map(Number)
        .filter((n) => Number.isInteger(n) && n > 0);
    }
  } catch {
    // Empty body scans all active brands with meta_ad_account_ids
  }

  try {
    const result = await syncMetaAdLabels(db, c.env, {
      triggerType: 'manual',
      brandIds,
    });
    return c.json(result, 200);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return c.json({ error: message }, 502);
  }
});

syncRouter.post('/tiktok-ads', async (c) => {
  const db = getDb(c.env.DB);
  let brandIds: number[] | undefined;

  try {
    const body = (await c.req.json()) as { brandIds?: number[] };
    if (Array.isArray(body?.brandIds) && body.brandIds.length > 0) {
      brandIds = body.brandIds
        .map(Number)
        .filter((n) => Number.isInteger(n) && n > 0);
    }
  } catch {
    // Empty body scans all active brands with tiktok_advertiser_ids
  }

  try {
    const result = await syncTikTokAdLabels(db, c.env, {
      triggerType: 'manual',
      brandIds,
    });
    return c.json(result, 200);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return c.json({ error: message }, 502);
  }
});

syncRouter.get('/logs', async (c) => {
  const db = getDb(c.env.DB);
  const logs = await db
    .select()
    .from(syncLogs)
    .orderBy(desc(syncLogs.started_at), desc(syncLogs.id))
    .limit(50);

  return c.json({ logs });
});

syncRouter.get('/quota', async (c) => {
  const db = getDb(c.env.DB);
  const now = new Date();
  const monthPrefix = `${now.getUTCFullYear()}-${String(
    now.getUTCMonth() + 1,
  ).padStart(2, '0')}`;
  const monthStartIso = `${monthPrefix}-01T00:00:00.000Z`;

  const monthLogs = await db
    .select()
    .from(syncLogs)
    .where(gte(syncLogs.started_at, monthStartIso));

  const apifyLogs = monthLogs.filter((l) => l.provider === 'apify');
  const tiktokLogs = apifyLogs.filter((l) => l.platform !== 'instagram');
  const instagramLogs = apifyLogs.filter((l) => l.platform === 'instagram');

  const tiktokItems = tiktokLogs.reduce((sum, l) => sum + l.items_fetched, 0);
  const tiktokCostUsd =
    Math.round(
      tiktokLogs.reduce((sum, l) => sum + l.estimated_cost_usd, 0) * 10000,
    ) / 10000;

  const instagramItems = instagramLogs.reduce(
    (sum, l) => sum + l.items_fetched,
    0,
  );
  const instagramCostUsd =
    Math.round(
      instagramLogs.reduce((sum, l) => sum + l.estimated_cost_usd, 0) * 10000,
    ) / 10000;

  const itemsFetched = tiktokItems + instagramItems;
  const totalCostUsd =
    Math.round((tiktokCostUsd + instagramCostUsd) * 10000) / 10000;

  const activeBrands = await db
    .select()
    .from(brands)
    .where(eq(brands.is_active, 1));

  const igEnabledBrands = activeBrands.filter(
    (b) => b.instagram_enabled === 1 && Boolean(b.instagram_username),
  );

  // Earliest next auto-sync due across both TikTok & Instagram schedules
  let nextAutoSyncAt: string | null = null;
  for (const b of activeBrands) {
    const tkDueMs = b.last_synced_at
      ? Date.parse(b.last_synced_at) + b.sync_interval_days * 24 * 60 * 60 * 1000
      : now.getTime();
    if (!Number.isNaN(tkDueMs)) {
      const dueIso = new Date(tkDueMs).toISOString();
      if (!nextAutoSyncAt || dueIso < nextAutoSyncAt) {
        nextAutoSyncAt = dueIso;
      }
    }

    if (b.instagram_enabled === 1 && b.instagram_username) {
      const igDueMs = b.instagram_last_synced_at
        ? Date.parse(b.instagram_last_synced_at) +
          b.sync_interval_days * 24 * 60 * 60 * 1000
        : now.getTime();
      if (!Number.isNaN(igDueMs)) {
        const dueIso = new Date(igDueMs).toISOString();
        if (!nextAutoSyncAt || dueIso < nextAutoSyncAt) {
          nextAutoSyncAt = dueIso;
        }
      }
    }
  }

  const estimatedItemsPerSync = activeBrands.reduce(
    (sum, b) => sum + b.videos_per_sync,
    0,
  );

  const quota: SyncQuota = {
    month: monthPrefix,
    items_fetched: itemsFetched,
    estimated_cost_usd: totalCostUsd,
    totalCostUsd,
    limitUsd: FREE_TIER_LIMIT_USD,
    free_tier_limit_usd: FREE_TIER_LIMIT_USD,
    usage_pct: round2((totalCostUsd / FREE_TIER_LIMIT_USD) * 100),
    cost_per_1k_usd: getCostPer1k(c.env),
    ig_cost_per_1k_usd: getIgCostPer1kProfiles(c.env),
    next_auto_sync_at: nextAutoSyncAt,
    active_brands_count: activeBrands.length,
    instagram_enabled_brands_count: igEnabledBrands.length,
    estimated_items_per_sync: estimatedItemsPerSync,
    byPlatform: {
      tiktok: {
        items: tiktokItems,
        costUsd: tiktokCostUsd,
      },
      instagram: {
        items: instagramItems,
        costUsd: instagramCostUsd,
      },
    },
  };

  return c.json(quota);
});
