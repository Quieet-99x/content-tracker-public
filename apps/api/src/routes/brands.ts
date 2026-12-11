import { Hono } from 'hono';
import { asc, desc, eq } from 'drizzle-orm';
import {
  normalizeUsername,
  type BrandWithStats,
  type CreateBrandInput,
  type UpdateBrandInput,
} from '@tiktok-workspace/shared';
import { getDb } from '../db';
import {
  brands,
  profileSnapshots,
  videos,
  videoSnapshots,
} from '../db/schema';
import type { Env } from '../env';
import { normalizeMetaAdAccountIdsString } from '../providers/meta-ads.provider';
import { normalizeTikTokAdvertiserIdsString } from '../providers/tiktok-ads.provider';

export const brandsRouter = new Hono<{ Bindings: Env }>();

function computeNextSyncDueAt(
  enabled: boolean,
  lastSyncedAt: string | null,
  intervalDays: number,
): string | null {
  if (!enabled) return null;
  if (!lastSyncedAt) return new Date().toISOString();
  const lastMs = Date.parse(lastSyncedAt);
  if (Number.isNaN(lastMs)) return new Date().toISOString();
  return new Date(lastMs + intervalDays * 24 * 60 * 60 * 1000).toISOString();
}

function cleanOptionalUsername(raw: string | null | undefined): string | null {
  if (raw === null || raw === undefined) return null;
  const normalized = normalizeUsername(raw);
  return normalized.length > 0 ? normalized : null;
}

brandsRouter.get('/', async (c) => {
  const db = getDb(c.env.DB);
  const allBrands = await db.select().from(brands).orderBy(asc(brands.id));
  const snapshots = await db
    .select()
    .from(profileSnapshots)
    .orderBy(desc(profileSnapshots.synced_at));

  const latestTkByBrand = new Map<number, typeof profileSnapshots.$inferSelect>();
  const latestIgByBrand = new Map<number, typeof profileSnapshots.$inferSelect>();

  for (const snap of snapshots) {
    if (snap.platform === 'instagram') {
      if (!latestIgByBrand.has(snap.brand_id)) {
        latestIgByBrand.set(snap.brand_id, snap);
      }
    } else if (!latestTkByBrand.has(snap.brand_id)) {
      latestTkByBrand.set(snap.brand_id, snap);
    }
  }

  const result: BrandWithStats[] = allBrands.map((b) => {
    const tkSnap = latestTkByBrand.get(b.id);
    const igSnap = latestIgByBrand.get(b.id);
    const igActive =
      b.is_active === 1 &&
      b.instagram_enabled === 1 &&
      Boolean(b.instagram_username);

    return {
      ...b,
      latest_followers: tkSnap?.followers ?? 0,
      latest_total_likes: tkSnap?.total_likes ?? 0,
      latest_total_videos: tkSnap?.total_videos ?? 0,
      verified: Boolean(tkSnap?.verified),
      next_sync_due_at: computeNextSyncDueAt(
        b.is_active === 1,
        b.last_synced_at,
        b.sync_interval_days,
      ),
      latest_ig_followers: igSnap?.followers ?? 0,
      latest_ig_posts: igSnap?.total_videos ?? 0,
      ig_verified: Boolean(igSnap?.verified),
      ig_next_sync_due_at: computeNextSyncDueAt(
        igActive,
        b.instagram_last_synced_at,
        b.sync_interval_days,
      ),
    };
  });

  return c.json({ brands: result });
});

brandsRouter.post('/', async (c) => {
  const db = getDb(c.env.DB);
  const body = (await c.req.json()) as Partial<CreateBrandInput>;

  const brandName = body.brand_name?.trim();
  const username = body.tiktok_username
    ? normalizeUsername(body.tiktok_username)
    : '';
  const igUsername = cleanOptionalUsername(body.instagram_username);
  const igEnabled = igUsername && body.instagram_enabled !== false ? 1 : 0;
  const metaAdAccountIds = normalizeMetaAdAccountIdsString(
    body.meta_ad_account_ids,
  );
  const tiktokAdvertiserIds = normalizeTikTokAdvertiserIdsString(
    body.tiktok_advertiser_ids,
  );

  if (!brandName || !username) {
    return c.json(
      { error: 'brand_name and tiktok_username are required' },
      400,
    );
  }

  const syncIntervalDays = Math.min(
    30,
    Math.max(1, Math.round(Number(body.sync_interval_days ?? 5))),
  );
  const videosPerSync = Math.min(
    50,
    Math.max(1, Math.round(Number(body.videos_per_sync ?? 12))),
  );
  const isActive = body.is_active === false ? 0 : 1;

  const existing = await db
    .select()
    .from(brands)
    .where(eq(brands.tiktok_username, username));
  if (existing.length > 0) {
    return c.json(
      { error: `Brand with TikTok username @${username} already exists` },
      409,
    );
  }

  if (igUsername) {
    const igConflict = await db
      .select()
      .from(brands)
      .where(eq(brands.instagram_username, igUsername));
    if (igConflict.length > 0) {
      return c.json(
        { error: `Instagram username @${igUsername} is already tracked` },
        409,
      );
    }
  }

  const nowIso = new Date().toISOString();
  const inserted = await db
    .insert(brands)
    .values({
      brand_name: brandName,
      tiktok_username: username,
      avatar_url: null,
      instagram_username: igUsername,
      instagram_avatar_url: null,
      instagram_enabled: igEnabled,
      instagram_last_synced_at: null,
      meta_ad_account_ids: metaAdAccountIds,
      tiktok_advertiser_ids: tiktokAdvertiserIds,
      is_active: isActive,
      sync_interval_days: syncIntervalDays,
      videos_per_sync: videosPerSync,
      last_synced_at: null,
      created_at: nowIso,
      updated_at: nowIso,
    })
    .returning();

  return c.json({ brand: inserted[0] }, 201);
});

brandsRouter.patch('/:id', async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id) || id <= 0) {
    return c.json({ error: 'Invalid brand id' }, 400);
  }

  const db = getDb(c.env.DB);
  const existing = await db.select().from(brands).where(eq(brands.id, id));
  if (existing.length === 0) {
    return c.json({ error: 'Brand not found' }, 404);
  }

  const body = (await c.req.json()) as Partial<UpdateBrandInput>;
  const updates: Partial<typeof brands.$inferInsert> = {
    updated_at: new Date().toISOString(),
  };

  if (body.brand_name !== undefined) {
    const trimmed = body.brand_name.trim();
    if (!trimmed) return c.json({ error: 'brand_name cannot be empty' }, 400);
    updates.brand_name = trimmed;
  }

  if (body.tiktok_username !== undefined) {
    const normalized = normalizeUsername(body.tiktok_username);
    if (!normalized) {
      return c.json({ error: 'tiktok_username cannot be empty' }, 400);
    }
    const conflict = await db
      .select()
      .from(brands)
      .where(eq(brands.tiktok_username, normalized));
    if (conflict.length > 0 && conflict[0].id !== id) {
      return c.json(
        { error: `Username @${normalized} is already tracked by another brand` },
        409,
      );
    }
    updates.tiktok_username = normalized;
  }

  if (body.instagram_username !== undefined) {
    const igUsername = cleanOptionalUsername(body.instagram_username);
    if (igUsername) {
      const igConflict = await db
        .select()
        .from(brands)
        .where(eq(brands.instagram_username, igUsername));
      if (igConflict.length > 0 && igConflict[0].id !== id) {
        return c.json(
          { error: `Instagram @${igUsername} is already tracked by another brand` },
          409,
        );
      }
    }
    updates.instagram_username = igUsername;
    if (!igUsername) {
      updates.instagram_enabled = 0;
    }
  }

  if (body.instagram_enabled !== undefined) {
    const effectiveIgUsername =
      updates.instagram_username !== undefined
        ? updates.instagram_username
        : existing[0].instagram_username;
    updates.instagram_enabled =
      body.instagram_enabled && effectiveIgUsername ? 1 : 0;
  }

  if (body.meta_ad_account_ids !== undefined) {
    updates.meta_ad_account_ids = normalizeMetaAdAccountIdsString(
      body.meta_ad_account_ids,
    );
  }

  if (body.tiktok_advertiser_ids !== undefined) {
    updates.tiktok_advertiser_ids = normalizeTikTokAdvertiserIdsString(
      body.tiktok_advertiser_ids,
    );
  }

  if (body.sync_interval_days !== undefined) {
    updates.sync_interval_days = Math.min(
      30,
      Math.max(1, Math.round(Number(body.sync_interval_days))),
    );
  }

  if (body.videos_per_sync !== undefined) {
    updates.videos_per_sync = Math.min(
      50,
      Math.max(1, Math.round(Number(body.videos_per_sync))),
    );
  }

  if (body.is_active !== undefined) {
    updates.is_active = body.is_active ? 1 : 0;
  }

  const updated = await db
    .update(brands)
    .set(updates)
    .where(eq(brands.id, id))
    .returning();

  return c.json({ brand: updated[0] });
});

brandsRouter.delete('/:id', async (c) => {
  const id = Number(c.req.param('id'));
  if (!Number.isInteger(id) || id <= 0) {
    return c.json({ error: 'Invalid brand id' }, 400);
  }

  const db = getDb(c.env.DB);
  const existing = await db.select().from(brands).where(eq(brands.id, id));
  if (existing.length === 0) {
    return c.json({ error: 'Brand not found' }, 404);
  }

  await db.delete(videoSnapshots).where(eq(videoSnapshots.brand_id, id));
  await db.delete(videos).where(eq(videos.brand_id, id));
  await db.delete(profileSnapshots).where(eq(profileSnapshots.brand_id, id));
  await db.delete(brands).where(eq(brands.id, id));
  return c.json({ deleted: true, id });
});
