import { and, desc, eq, inArray } from 'drizzle-orm';
import {
  calculateER,
  calculateErByFollowers,
  calculateEstimatedCost,
  calculateSaveRate,
  calculateShareRate,
  normalizeUsername,
  type PlatformFilter,
  type PlatformType,
  type SyncTriggerType,
} from '@tiktok-workspace/shared';
import type { AppDb } from '../db';
import {
  brands,
  profileSnapshots,
  syncLogs,
  videos,
  videoSnapshots,
} from '../db/schema';
import type { Env } from '../env';
import { ApifyInstagramProvider } from '../providers/apify-instagram.provider';
import { ApifyProvider } from '../providers/apify.provider';
import {
  MetaAdsProvider,
  normalizeCaptionKey,
  parseMetaAdAccountIds,
  type DetectedUepPost,
} from '../providers/meta-ads.provider';
import { MockProvider } from '../providers/mock.provider';
import type { NormalizedSyncPayload } from '../providers/provider.interface';
import {
  TikTokAdsProvider,
  parseTikTokAdvertiserIds,
  type DetectedTikTokSparkPost,
} from '../providers/tiktok-ads.provider';

const apifyTikTokProvider = new ApifyProvider();
const apifyInstagramProvider = new ApifyInstagramProvider();
const metaAdsProvider = new MetaAdsProvider();
const tiktokAdsProvider = new TikTokAdsProvider();
const mockProvider = new MockProvider();

export function getCostPer1k(env: Env): number {
  const parsed = Number(env.APIFY_COST_PER_1K_USD ?? '3.0');
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 3.0;
}

export function getIgCostPer1kProfiles(env: Env): number {
  const parsed = Number(env.APIFY_IG_COST_PER_1K_PROFILES_USD ?? '2.6');
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 2.6;
}

export function getIgReelCostPer1k(env: Env): number {
  const parsed = Number(env.APIFY_IG_REEL_COST_PER_1K_USD ?? '2.6');
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 2.6;
}

export async function ingestNormalizedPayload(
  db: AppDb,
  env: Env,
  syncLogId: number,
  payload: NormalizedSyncPayload,
  syncedAt: string,
  options: { isMock?: boolean; keepLogRunning?: boolean } = {},
) {
  const platform = payload.platform;
  const allBrands = await db.select().from(brands);

  const brandByUsername = new Map<string, typeof brands.$inferSelect>();
  for (const b of allBrands) {
    if (platform === 'tiktok') {
      brandByUsername.set(normalizeUsername(b.tiktok_username), b);
    } else if (b.instagram_username) {
      brandByUsername.set(normalizeUsername(b.instagram_username), b);
    }
  }

  const syncedBrandIds = new Set<number>();
  const syncedUsernames: string[] = [];
  const followersByBrandId = new Map<number, number>();

  // 1. Insert profile snapshots (1 per brand per sync per platform)
  for (const profile of payload.profiles) {
    const brand = brandByUsername.get(normalizeUsername(profile.username));
    if (!brand) continue;

    syncedBrandIds.add(brand.id);
    syncedUsernames.push(normalizeUsername(profile.username));
    followersByBrandId.set(brand.id, profile.followers);

    await db.insert(profileSnapshots).values({
      brand_id: brand.id,
      platform,
      sync_log_id: syncLogId,
      followers: profile.followers,
      following: profile.following,
      total_likes: profile.total_likes,
      total_videos: profile.total_videos,
      verified: profile.verified ? 1 : 0,
      bio: profile.bio,
      synced_at: syncedAt,
    });

    if (platform === 'tiktok') {
      await db
        .update(brands)
        .set({
          avatar_url: profile.avatar_url ?? brand.avatar_url,
          last_synced_at: syncedAt,
          updated_at: syncedAt,
        })
        .where(eq(brands.id, brand.id));
    } else {
      await db
        .update(brands)
        .set({
          instagram_avatar_url:
            profile.avatar_url ?? brand.instagram_avatar_url,
          instagram_last_synced_at: syncedAt,
          updated_at: syncedAt,
        })
        .where(eq(brands.id, brand.id));
    }
  }

  // 2. Fetch existing videos to compute prev_views and preserve Reel views during Stage 1 IG profile ingest
  const incomingVideoIds = payload.videos.map((v) => v.video_id);
  const existingVideoMap = new Map<
    string,
    {
      latest_views: number;
      prev_views: number | null;
      views_delta: number | null;
    }
  >();

  const CHUNK_SIZE = 80;
  for (let i = 0; i < incomingVideoIds.length; i += CHUNK_SIZE) {
    const chunk = incomingVideoIds.slice(i, i + CHUNK_SIZE);
    if (chunk.length === 0) continue;
    const rows = await db
      .select({
        video_id: videos.video_id,
        latest_views: videos.latest_views,
        prev_views: videos.prev_views,
        views_delta: videos.views_delta,
      })
      .from(videos)
      .where(inArray(videos.video_id, chunk));
    for (const row of rows) {
      existingVideoMap.set(row.video_id, {
        latest_views: row.latest_views,
        prev_views: row.prev_views,
        views_delta: row.views_delta,
      });
    }
  }

  // 3. Upsert videos and append video_snapshots
  let videosProcessed = 0;
  for (const video of payload.videos) {
    const brand = brandByUsername.get(normalizeUsername(video.username));
    if (!brand) continue;

    syncedBrandIds.add(brand.id);

    const brandFollowers = followersByBrandId.get(brand.id) ?? 0;
    const erByFollowers = calculateErByFollowers(
      brandFollowers,
      video.likes,
      video.comments,
    );

    const existing = existingVideoMap.get(video.video_id);
    // During IG Stage 1 (profile-scraper), videoPlayCount is absent (0). Preserve existing non-zero views until Stage 2 arrives.
    const preserveExistingViews =
      platform === 'instagram' &&
      video.content_type === 'reel' &&
      video.views === 0 &&
      existing &&
      existing.latest_views > 0;

    const effectiveViews = preserveExistingViews
      ? existing.latest_views
      : video.views;

    let er = 0;
    let saveRate = 0;
    let shareRate = 0;

    if (platform === 'instagram') {
      er =
        video.content_type === 'reel' && effectiveViews > 0
          ? calculateER(effectiveViews, video.likes, video.comments, 0, 0)
          : erByFollowers;
      saveRate = 0;
      shareRate = 0;
    } else {
      er = calculateER(
        effectiveViews,
        video.likes,
        video.comments,
        video.shares,
        video.saves,
      );
      saveRate = calculateSaveRate(effectiveViews, video.saves);
      shareRate = calculateShareRate(effectiveViews, video.shares);
    }

    let prevViews: number | null = null;
    let viewsDelta: number | null = null;
    if (preserveExistingViews) {
      prevViews = existing.prev_views;
      viewsDelta = existing.views_delta;
    } else if (platform === 'tiktok' || (video.content_type === 'reel' && video.views > 0)) {
      prevViews = existing && existing.latest_views > 0 ? existing.latest_views : null;
      viewsDelta = prevViews !== null ? effectiveViews - prevViews : null;
    }

    await db
      .insert(videos)
      .values({
        video_id: video.video_id,
        brand_id: brand.id,
        platform,
        content_type: video.content_type,
        caption: video.caption,
        video_url: video.video_url,
        cover_url: video.cover_url,
        duration_sec: video.duration_sec,
        music_name: video.music_name,
        music_author: video.music_author,
        hashtags_json: JSON.stringify(video.hashtags),
        published_at: video.published_at,
        latest_views: effectiveViews,
        latest_likes: video.likes,
        latest_comments: video.comments,
        latest_shares: video.shares,
        latest_saves: video.saves,
        latest_er: er,
        latest_er_by_followers: erByFollowers,
        latest_save_rate: saveRate,
        latest_share_rate: shareRate,
        prev_views: prevViews,
        views_delta: viewsDelta,
        last_synced_at: syncedAt,
      })
      .onConflictDoUpdate({
        target: videos.video_id,
        set: {
          platform,
          content_type: video.content_type,
          caption: video.caption,
          video_url: video.video_url,
          cover_url: video.cover_url,
          duration_sec: video.duration_sec,
          music_name: video.music_name,
          music_author: video.music_author,
          hashtags_json: JSON.stringify(video.hashtags),
          latest_views: effectiveViews,
          latest_likes: video.likes,
          latest_comments: video.comments,
          latest_shares: video.shares,
          latest_saves: video.saves,
          latest_er: er,
          latest_er_by_followers: erByFollowers,
          latest_save_rate: saveRate,
          latest_share_rate: shareRate,
          prev_views: prevViews,
          views_delta: viewsDelta,
          last_synced_at: syncedAt,
        },
      });

    await db.insert(videoSnapshots).values({
      video_id: video.video_id,
      brand_id: brand.id,
      platform,
      sync_log_id: syncLogId,
      views: effectiveViews,
      likes: video.likes,
      comments: video.comments,
      shares: video.shares,
      saves: video.saves,
      er,
      synced_at: syncedAt,
    });

    videosProcessed++;
  }

  for (const brandId of syncedBrandIds) {
    if (platform === 'tiktok') {
      await db
        .update(brands)
        .set({ last_synced_at: syncedAt, updated_at: syncedAt })
        .where(eq(brands.id, brandId));
    } else {
      await db
        .update(brands)
        .set({ instagram_last_synced_at: syncedAt, updated_at: syncedAt })
        .where(eq(brands.id, brandId));
    }
  }

  const itemsFetched = payload.rawItemCount || videosProcessed;
  const estimatedCost = options.isMock
    ? 0
    : platform === 'instagram'
      ? calculateEstimatedCost(
          payload.profilesFetchedCount || payload.profiles.length,
          getIgCostPer1kProfiles(env),
        )
      : calculateEstimatedCost(itemsFetched, getCostPer1k(env));

  await db
    .update(syncLogs)
    .set({
      status: options.keepLogRunning ? 'running' : 'success',
      items_fetched: itemsFetched,
      estimated_cost_usd: estimatedCost,
      finished_at: options.keepLogRunning ? null : syncedAt,
    })
    .where(eq(syncLogs.id, syncLogId));

  return {
    platform,
    brandsSynced: syncedBrandIds.size,
    syncedUsernames: Array.from(new Set(syncedUsernames)),
    videosProcessed,
    itemsFetched,
    profilesFetched: payload.profilesFetchedCount,
    estimatedCost,
  };
}

/**
 * Stage 2 Instagram Reels Views ingestion:
 * Enriches Reels with authentic videoPlayCount, computes prev_views / views_delta / ER by Views,
 * updates video_snapshots, and closes the parent sync_logs entry with combined cost.
 */
async function ingestInstagramReelsPayload(
  db: AppDb,
  env: Env,
  syncLogId: number,
  stage1CostUsd: number,
  stage1ItemsFetched: number,
  payload: NormalizedSyncPayload,
  syncedAt: string,
) {
  const allBrands = await db.select().from(brands);
  const brandByIgUsername = new Map<string, typeof brands.$inferSelect>();
  for (const b of allBrands) {
    if (b.instagram_username) {
      brandByIgUsername.set(normalizeUsername(b.instagram_username), b);
    }
  }

  // Latest IG followers per brand for latest_er_by_followers
  const igSnaps = await db
    .select()
    .from(profileSnapshots)
    .where(eq(profileSnapshots.platform, 'instagram'))
    .orderBy(desc(profileSnapshots.synced_at));
  const followersByBrand = new Map<number, number>();
  for (const s of igSnaps) {
    if (!followersByBrand.has(s.brand_id)) {
      followersByBrand.set(s.brand_id, s.followers);
    }
  }

  const incomingIds = payload.videos.map((v) => v.video_id);
  const existingVideoMap = new Map<
    string,
    { latest_views: number; prev_views: number | null; views_delta: number | null }
  >();
  const CHUNK_SIZE = 80;
  for (let i = 0; i < incomingIds.length; i += CHUNK_SIZE) {
    const chunk = incomingIds.slice(i, i + CHUNK_SIZE);
    if (chunk.length === 0) continue;
    const rows = await db
      .select({
        video_id: videos.video_id,
        latest_views: videos.latest_views,
        prev_views: videos.prev_views,
        views_delta: videos.views_delta,
      })
      .from(videos)
      .where(inArray(videos.video_id, chunk));
    for (const r of rows) {
      existingVideoMap.set(r.video_id, {
        latest_views: r.latest_views,
        prev_views: r.prev_views,
        views_delta: r.views_delta,
      });
    }
  }

  let reelsEnriched = 0;
  let newReelsAdded = 0;

  for (const reel of payload.videos) {
    const brand = brandByIgUsername.get(normalizeUsername(reel.username));
    if (!brand) continue;

    const existing = existingVideoMap.get(reel.video_id);
    const followers = followersByBrand.get(brand.id) ?? 0;
    const erByFollowers = calculateErByFollowers(
      followers,
      reel.likes,
      reel.comments,
    );
    const er =
      reel.views > 0
        ? calculateER(reel.views, reel.likes, reel.comments, 0, 0)
        : erByFollowers;

    // Only compute prev_views / views_delta when a prior non-zero view count existed
    const prevViews =
      existing && existing.latest_views > 0 ? existing.latest_views : null;
    const viewsDelta = prevViews !== null ? reel.views - prevViews : null;

    if (!existing) {
      newReelsAdded++;
    }

    await db
      .insert(videos)
      .values({
        video_id: reel.video_id,
        brand_id: brand.id,
        platform: 'instagram',
        content_type: 'reel',
        caption: reel.caption,
        video_url: reel.video_url,
        cover_url: reel.cover_url,
        duration_sec: reel.duration_sec,
        music_name: reel.music_name,
        music_author: reel.music_author,
        hashtags_json: JSON.stringify(reel.hashtags),
        published_at: reel.published_at,
        latest_views: reel.views,
        latest_likes: reel.likes,
        latest_comments: reel.comments,
        latest_shares: 0,
        latest_saves: 0,
        latest_er: er,
        latest_er_by_followers: erByFollowers,
        latest_save_rate: 0,
        latest_share_rate: 0,
        prev_views: prevViews,
        views_delta: viewsDelta,
        last_synced_at: syncedAt,
      })
      .onConflictDoUpdate({
        target: videos.video_id,
        set: {
          content_type: 'reel',
          latest_views: reel.views,
          latest_likes: reel.likes,
          latest_comments: reel.comments,
          latest_er: er,
          latest_er_by_followers: erByFollowers,
          prev_views: prevViews,
          views_delta: viewsDelta,
          duration_sec: reel.duration_sec,
          last_synced_at: syncedAt,
        },
      });

    // Update Stage 1 snapshot row for this (video_id, sync_log_id) if present, else insert new snapshot row
    const existingSnap = await db
      .select({ id: videoSnapshots.id })
      .from(videoSnapshots)
      .where(
        and(
          eq(videoSnapshots.video_id, reel.video_id),
          eq(videoSnapshots.sync_log_id, syncLogId),
        ),
      );

    if (existingSnap.length > 0) {
      await db
        .update(videoSnapshots)
        .set({
          views: reel.views,
          likes: reel.likes,
          comments: reel.comments,
          er,
          synced_at: syncedAt,
        })
        .where(eq(videoSnapshots.id, existingSnap[0].id));
    } else {
      await db.insert(videoSnapshots).values({
        video_id: reel.video_id,
        brand_id: brand.id,
        platform: 'instagram',
        sync_log_id: syncLogId,
        views: reel.views,
        likes: reel.likes,
        comments: reel.comments,
        shares: 0,
        saves: 0,
        er,
        synced_at: syncedAt,
      });
    }

    reelsEnriched++;
  }

  // Apify instagram-reel-scraper cost: $0.001 actor start + $2.60 / 1,000 reels
  const reelCostUsd =
    (payload.rawItemCount > 0 ? 0.001 : 0) +
    calculateEstimatedCost(payload.rawItemCount, getIgReelCostPer1k(env));
  const combinedCost =
    Math.round((stage1CostUsd + reelCostUsd) * 10000) / 10000;
  const totalItems = stage1ItemsFetched + newReelsAdded;

  await db
    .update(syncLogs)
    .set({
      status: 'success',
      items_fetched: totalItems,
      estimated_cost_usd: combinedCost,
      finished_at: syncedAt,
    })
    .where(eq(syncLogs.id, syncLogId));

  return {
    platform: 'instagram' as const,
    stage: 'reels' as const,
    reelsEnriched,
    newReelsAdded,
    combinedCost,
  };
}

function isBrandDueForSync(
  lastSyncedAt: string | null,
  intervalDays: number,
  nowMs: number,
): boolean {
  if (!lastSyncedAt) return true;
  const lastMs = Date.parse(lastSyncedAt);
  if (Number.isNaN(lastMs)) return true;
  const elapsedHours = (nowMs - lastMs) / (1000 * 60 * 60);
  const thresholdHours = Math.max(1, intervalDays * 24 - 2);
  return elapsedHours >= thresholdHours;
}

async function triggerSinglePlatformApifySync(
  db: AppDb,
  env: Env,
  platform: PlatformType,
  triggerType: SyncTriggerType,
  requestedBrandIds?: number[],
) {
  const now = new Date();
  const nowIso = now.toISOString();

  let targetBrands = await db
    .select()
    .from(brands)
    .where(eq(brands.is_active, 1));

  if (platform === 'instagram') {
    targetBrands = targetBrands.filter(
      (b) => b.instagram_enabled === 1 && Boolean(b.instagram_username?.trim()),
    );
  }

  if (requestedBrandIds && requestedBrandIds.length > 0) {
    const idSet = new Set(requestedBrandIds);
    targetBrands = targetBrands.filter((b) => idSet.has(b.id));
  } else if (triggerType === 'cron') {
    targetBrands = targetBrands.filter((brand) => {
      const last =
        platform === 'tiktok'
          ? brand.last_synced_at
          : brand.instagram_last_synced_at;
      return isBrandDueForSync(last, brand.sync_interval_days, now.getTime());
    });
  }

  if (targetBrands.length === 0) {
    return {
      platform,
      triggered: false,
      message:
        triggerType === 'cron'
          ? `No active ${platform} brands due for sync right now`
          : `No active ${platform} brands matched the sync request`,
      syncLogId: null,
      brandsTargeted: 0,
      estimatedItems: 0,
    };
  }

  const inserted = await db
    .insert(syncLogs)
    .values({
      platform,
      provider: 'apify',
      trigger_type: triggerType,
      status: 'running',
      brands_targeted: targetBrands.length,
      items_fetched: 0,
      estimated_cost_usd: 0,
      started_at: nowIso,
    })
    .returning();

  const syncLog = inserted[0];

  try {
    const provider =
      platform === 'instagram' ? apifyInstagramProvider : apifyTikTokProvider;

    const runResult = await provider.triggerAsyncRun(
      targetBrands.map((b) => ({
        id: b.id,
        brand_name: b.brand_name,
        username:
          platform === 'instagram'
            ? (b.instagram_username as string)
            : b.tiktok_username,
        videos_per_sync: b.videos_per_sync,
      })),
      syncLog.id,
      env,
    );

    await db
      .update(syncLogs)
      .set({
        apify_run_id: runResult.runId,
      })
      .where(eq(syncLogs.id, syncLog.id));

    return {
      platform,
      triggered: true,
      syncLogId: syncLog.id,
      apifyRunId: runResult.runId,
      brandsTargeted: targetBrands.length,
      estimatedItems:
        platform === 'instagram'
          ? targetBrands.length * 12
          : targetBrands.reduce((sum, b) => sum + b.videos_per_sync, 0),
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await db
      .update(syncLogs)
      .set({
        status: 'failed',
        error_message: message,
        finished_at: new Date().toISOString(),
      })
      .where(eq(syncLogs.id, syncLog.id));
    throw err;
  }
}

export async function triggerApifySync(
  db: AppDb,
  env: Env,
  triggerType: SyncTriggerType,
  options: { platform?: PlatformFilter; brandIds?: number[] } = {},
) {
  const requestedPlatform: PlatformFilter = options.platform ?? 'all';
  const platformsToRun: PlatformType[] =
    requestedPlatform === 'all' ? ['tiktok', 'instagram'] : [requestedPlatform];

  const runs = [];
  const errors: string[] = [];

  for (const platform of platformsToRun) {
    try {
      const res = await triggerSinglePlatformApifySync(
        db,
        env,
        platform,
        triggerType,
        options.brandIds,
      );
      runs.push(res);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      errors.push(`${platform}: ${msg}`);
    }
  }

  if (runs.length === 0 && errors.length > 0) {
    throw new Error(errors.join(' | '));
  }

  const triggeredRuns = runs.filter((r) => r.triggered);
  const firstTriggered = triggeredRuns[0];

  return {
    triggered: triggeredRuns.length > 0,
    syncLogId: firstTriggered?.syncLogId ?? null,
    apifyRunId: firstTriggered?.apifyRunId,
    brandsTargeted: triggeredRuns.reduce((s, r) => s + r.brandsTargeted, 0),
    estimatedItems: triggeredRuns.reduce((s, r) => s + r.estimatedItems, 0),
    runs,
    errors: errors.length > 0 ? errors : undefined,
    message:
      triggeredRuns.length > 0
        ? `Started ${triggeredRuns.map((r) => r.platform).join(' & ')} async sync`
        : runs.map((r) => r.message).join('; '),
  };
}

export async function handleApifyWebhook(
  db: AppDb,
  env: Env,
  syncLogId: number,
  webhookBody: {
    eventType?: string;
    resource?: {
      id?: string;
      status?: string;
      statusMessage?: string;
      defaultDatasetId?: string;
    };
  },
  options: { igStage?: 'profiles' | 'reels' } = {},
) {
  const existingLogs = await db
    .select()
    .from(syncLogs)
    .where(eq(syncLogs.id, syncLogId));

  const syncLog = existingLogs[0];
  if (!syncLog) {
    return { found: false, status: 'not_found' as const };
  }

  const platform: PlatformType =
    syncLog.platform === 'instagram' ? 'instagram' : 'tiktok';
  const nowIso = new Date().toISOString();
  const eventType = webhookBody.eventType ?? '';
  const resource = webhookBody.resource ?? {};

  const isFailedEvent =
    eventType === 'ACTOR.RUN.FAILED' ||
    eventType === 'ACTOR.RUN.ABORTED' ||
    resource.status === 'FAILED' ||
    resource.status === 'ABORTED';

  if (isFailedEvent) {
    // If Stage 2 (Reels) failed after Stage 1 succeeded, keep Stage 1 data and note the partial error
    if (platform === 'instagram' && options.igStage === 'reels' && syncLog.items_fetched > 0) {
      await db
        .update(syncLogs)
        .set({
          status: 'success',
          error_message: `Stage 2 Reels Views failed: ${resource.statusMessage || eventType}`,
          finished_at: nowIso,
        })
        .where(eq(syncLogs.id, syncLogId));
      return { found: true, status: 'partial_success' as const, platform };
    }

    await db
      .update(syncLogs)
      .set({
        status: 'failed',
        apify_run_id: resource.id ?? syncLog.apify_run_id,
        error_message:
          resource.statusMessage ||
          `Apify ${platform} actor run ended with ${eventType || resource.status}`,
        finished_at: nowIso,
      })
      .where(eq(syncLogs.id, syncLogId));

    return { found: true, status: 'failed' as const, platform };
  }

  const datasetId = resource.defaultDatasetId;
  if (!datasetId) {
    await db
      .update(syncLogs)
      .set({
        status: 'failed',
        error_message: 'Apify webhook payload missing resource.defaultDatasetId',
        finished_at: nowIso,
      })
      .where(eq(syncLogs.id, syncLogId));
    return { found: true, status: 'failed' as const, platform };
  }

  try {
    // Instagram Stage 2: Enrich Reels with authentic videoPlayCount
    if (platform === 'instagram' && options.igStage === 'reels') {
      const reelsPayload = await apifyInstagramProvider.fetchReelsDatasetItems(
        datasetId,
        env,
      );
      const result = await ingestInstagramReelsPayload(
        db,
        env,
        syncLogId,
        syncLog.estimated_cost_usd,
        syncLog.items_fetched,
        reelsPayload,
        nowIso,
      );
      return { found: true, status: 'success' as const, ...result };
    }

    // Instagram Stage 1: Profiles + 12 latest feed posts -> chain Stage 2 Reels Views
    if (platform === 'instagram') {
      const profilePayload = await apifyInstagramProvider.fetchDatasetItems(
        datasetId,
        env,
      );
      const hasProfiles = profilePayload.profiles.length > 0;
      const stage1Result = await ingestNormalizedPayload(
        db,
        env,
        syncLogId,
        profilePayload,
        nowIso,
        { isMock: false, keepLogRunning: hasProfiles },
      );

      if (hasProfiles && stage1Result.syncedUsernames.length > 0) {
        try {
          const allActive = await db
            .select({ videos_per_sync: brands.videos_per_sync })
            .from(brands)
            .where(eq(brands.is_active, 1));
          const resultsLimit = Math.max(
            ...allActive.map((b) => b.videos_per_sync || 12),
            12,
          );
          const reelsRun = await apifyInstagramProvider.triggerAsyncReelsRun(
            stage1Result.syncedUsernames,
            resultsLimit,
            syncLogId,
            env,
          );
          await db
            .update(syncLogs)
            .set({ apify_run_id: `${syncLog.apify_run_id ?? ''}+${reelsRun.runId}` })
            .where(eq(syncLogs.id, syncLogId));
          return {
            found: true,
            status: 'running_stage2_reels' as const,
            ...stage1Result,
            reelsRunId: reelsRun.runId,
          };
        } catch (stage2Err) {
          const msg =
            stage2Err instanceof Error ? stage2Err.message : String(stage2Err);
          await db
            .update(syncLogs)
            .set({
              status: 'success',
              error_message: `Profiles saved; Stage 2 Reels trigger failed: ${msg}`,
              finished_at: nowIso,
            })
            .where(eq(syncLogs.id, syncLogId));
          return { found: true, status: 'partial_success' as const, ...stage1Result };
        }
      }

      return { found: true, status: 'success' as const, ...stage1Result };
    }

    // TikTok ingestion (unchanged)
    const payload = await apifyTikTokProvider.fetchDatasetItems(datasetId, env);
    const result = await ingestNormalizedPayload(
      db,
      env,
      syncLogId,
      payload,
      nowIso,
      { isMock: false },
    );
    return { found: true, status: 'success' as const, ...result };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await db
      .update(syncLogs)
      .set({
        status: 'failed',
        error_message: message,
        finished_at: new Date().toISOString(),
      })
      .where(eq(syncLogs.id, syncLogId));
    throw err;
  }
}

export async function runMockSync(
  db: AppDb,
  env: Env,
  platformFilter: PlatformFilter = 'all',
) {
  const now = new Date();
  const nowIso = now.toISOString();
  const seeds = mockProvider.getBrandSeeds();
  const platformsToSeed: PlatformType[] =
    platformFilter === 'all' ? ['tiktok', 'instagram'] : [platformFilter];

  const seededBrandIds: number[] = [];
  for (const seed of seeds) {
    const tkUsername = normalizeUsername(seed.tiktok_username);
    const igUsername = normalizeUsername(seed.instagram_username);
    const existing = await db
      .select()
      .from(brands)
      .where(eq(brands.tiktok_username, tkUsername));

    if (existing.length > 0) {
      seededBrandIds.push(existing[0].id);
      await db
        .update(brands)
        .set({
          brand_name: seed.brand_name,
          avatar_url: seed.avatar_url,
          instagram_username: igUsername,
          instagram_avatar_url: seed.instagram_avatar_url,
          instagram_enabled: 1,
          is_active: 1,
          updated_at: nowIso,
        })
        .where(eq(brands.id, existing[0].id));
    } else {
      const inserted = await db
        .insert(brands)
        .values({
          brand_name: seed.brand_name,
          tiktok_username: tkUsername,
          avatar_url: seed.avatar_url,
          instagram_username: igUsername,
          instagram_avatar_url: seed.instagram_avatar_url,
          instagram_enabled: 1,
          is_active: 1,
          sync_interval_days: 5,
          videos_per_sync: 12,
          last_synced_at: null,
          instagram_last_synced_at: null,
          created_at: nowIso,
          updated_at: nowIso,
        })
        .returning();
      seededBrandIds.push(inserted[0].id);
    }
  }

  const periodSummaries = [];

  for (const platform of platformsToSeed) {
    if (seededBrandIds.length > 0) {
      await db
        .delete(videoSnapshots)
        .where(
          and(
            inArray(videoSnapshots.brand_id, seededBrandIds),
            eq(videoSnapshots.platform, platform),
          ),
        );
      await db
        .delete(profileSnapshots)
        .where(
          and(
            inArray(profileSnapshots.brand_id, seededBrandIds),
            eq(profileSnapshots.platform, platform),
          ),
        );
      await db
        .delete(videos)
        .where(
          and(
            inArray(videos.brand_id, seededBrandIds),
            eq(videos.platform, platform),
          ),
        );
    }

    await db
      .delete(syncLogs)
      .where(
        and(
          eq(syncLogs.provider, 'mock'),
          eq(syncLogs.trigger_type, 'mock'),
          eq(syncLogs.platform, platform),
        ),
      );

    const periods =
      platform === 'instagram'
        ? mockProvider.generateInstagramSnapshotPeriods(now)
        : mockProvider.generateSnapshotPeriods(now);

    for (const period of periods) {
      const insertedLog = await db
        .insert(syncLogs)
        .values({
          platform,
          provider: 'mock',
          trigger_type: 'mock',
          apify_run_id: null,
          status: 'running',
          brands_targeted: seeds.length,
          items_fetched: 0,
          estimated_cost_usd: 0,
          started_at: period.syncedAt,
        })
        .returning();

      const syncLog = insertedLog[0];
      const summary = await ingestNormalizedPayload(
        db,
        env,
        syncLog.id,
        period.payload,
        period.syncedAt,
        { isMock: true },
      );

      periodSummaries.push({
        syncLogId: syncLog.id,
        syncedAt: period.syncedAt,
        ...summary,
      });
    }
  }

  return {
    platform: platformFilter,
    brandsSeeded: seededBrandIds.length,
    periodsCreated: periodSummaries.length,
    periods: periodSummaries,
  };
}

/**
 * Read-only mirror of UEP (Use Existing Post) Instagram ads from Meta Marketing API.
 * Matches extracted shortCodes against `videos.video_id = 'ig_<shortCode>'` and flags `is_ad = 1`.
 */
export async function syncMetaAdLabels(
  db: AppDb,
  env: Env,
  options: { triggerType?: SyncTriggerType; brandIds?: number[] } = {},
) {
  if (!env.META_ACCESS_TOKEN) {
    throw new Error('META_ACCESS_TOKEN is not configured');
  }

  const nowIso = new Date().toISOString();
  const triggerType = options.triggerType ?? 'manual';

  let targetBrands = await db
    .select()
    .from(brands)
    .where(eq(brands.is_active, 1));

  if (options.brandIds && options.brandIds.length > 0) {
    const idSet = new Set(options.brandIds);
    targetBrands = targetBrands.filter((b) => idSet.has(b.id));
  }

  const adAccountSet = new Set<string>();
  const linkedBrandCount = targetBrands.filter((b) => {
    const ids = parseMetaAdAccountIds(b.meta_ad_account_ids);
    ids.forEach((id) => adAccountSet.add(id));
    return ids.length > 0;
  }).length;

  const uniqueAccounts = Array.from(adAccountSet);
  if (uniqueAccounts.length === 0) {
    return {
      ok: true,
      accountsScanned: 0,
      adsScanned: 0,
      uepShortCodesFound: 0,
      videosMatched: 0,
      errors: [] as string[],
      message: 'No Meta Ad Account IDs configured on active brands',
    };
  }

  const insertedLog = await db
    .insert(syncLogs)
    .values({
      platform: 'instagram',
      provider: 'meta_ads',
      trigger_type: triggerType,
      apify_run_id: `${uniqueAccounts.length} ad accounts`,
      status: 'running',
      brands_targeted: linkedBrandCount,
      items_fetched: 0,
      estimated_cost_usd: 0,
      started_at: nowIso,
    })
    .returning();
  const syncLog = insertedLog[0];

  try {
    const mergedByShortCode = new Map<string, DetectedUepPost>();
    // Map adAccountId -> captionKey -> DetectedUepPost (scoped strictly to brands linked to that ad account!)
    const captionMapsByAccount = new Map<string, Map<string, DetectedUepPost>>();
    let totalAdsScanned = 0;
    const accountErrors: string[] = [];

    // Concurrency-limited worker pool (5 concurrent accounts) so AbortSignal.timeout()
    // starts only when an account actually begins fetching (never while waiting in Workers'
    // 6-connection socket queue). Dynamically caps maxPages to stay safely under 50 subrequests.
    const maxPagesPerAccount = Math.max(
      1,
      Math.min(2, Math.floor(42 / Math.max(1, uniqueAccounts.length))),
    );
    const CONCURRENCY = 5;
    let nextIdx = 0;
    const results: Array<
      Awaited<ReturnType<MetaAdsProvider['scanAdAccountForUep']>>
    > = [];

    const runWorker = async () => {
      while (nextIdx < uniqueAccounts.length) {
        const actId = uniqueAccounts[nextIdx++];
        const res = await metaAdsProvider.scanAdAccountForUep(actId, env, {
          maxPages: maxPagesPerAccount,
          lookbackDays: 180,
        });
        results.push(res);
      }
    };

    await Promise.all(
      Array.from(
        { length: Math.min(CONCURRENCY, uniqueAccounts.length) },
        () => runWorker(),
      ),
    );

    for (const res of results) {
      totalAdsScanned += res.adsScanned;
      if (res.error) {
        accountErrors.push(`${res.adAccountId}: ${res.error}`);
      }
      captionMapsByAccount.set(res.adAccountId, res.byCaptionKey);
      for (const [code, info] of res.byShortCode.entries()) {
        const prev = mergedByShortCode.get(code);
        if (!prev || info.status === 'ACTIVE') {
          mergedByShortCode.set(code, info);
        }
      }
    }

    // Build brand_id -> linked ad account IDs map for brand-scoped UEP caption matching
    const accountsByBrandId = new Map<number, string[]>();
    for (const b of targetBrands) {
      accountsByBrandId.set(b.id, parseMetaAdAccountIds(b.meta_ad_account_ids));
    }

    // Match against existing Instagram videos in D1 (by shortCode OR brand-scoped UEP caption key)
    const igVideos = await db
      .select({
        video_id: videos.video_id,
        brand_id: videos.brand_id,
        caption: videos.caption,
        ad_source: videos.ad_source,
        ad_detected_at: videos.ad_detected_at,
      })
      .from(videos)
      .where(eq(videos.platform, 'instagram'));

    let videosMatched = 0;
    const matchedVideoIds: string[] = [];

    for (const v of igVideos) {
      if (!v.video_id.startsWith('ig_')) continue;
      const shortCode = v.video_id.slice(3);

      let hit: DetectedUepPost | undefined = mergedByShortCode.get(shortCode);

      if (!hit) {
        const capKey = normalizeCaptionKey(v.caption);
        const brandAccounts = accountsByBrandId.get(v.brand_id) ?? [];
        if (capKey && brandAccounts.length > 0) {
          for (const actId of brandAccounts) {
            const capHit = captionMapsByAccount.get(actId)?.get(capKey);
            if (capHit) {
              if (!hit || capHit.status === 'ACTIVE') {
                hit = capHit;
              }
            }
          }
        }
      }

      if (!hit) continue;

      videosMatched++;
      matchedVideoIds.push(v.video_id);

      await db
        .update(videos)
        .set({
          is_ad: 1,
          ad_source: v.ad_source === 'manual' ? 'manual' : 'meta_uep',
          ad_status: hit.status,
          ad_detected_at: v.ad_detected_at ?? nowIso,
        })
        .where(eq(videos.video_id, v.video_id));
    }

    const totalUepCaptionKeys = Array.from(captionMapsByAccount.values()).reduce(
      (sum, m) => sum + m.size,
      0,
    );

    await db
      .update(syncLogs)
      .set({
        status: 'success',
        items_fetched: videosMatched,
        estimated_cost_usd: 0,
        error_message:
          accountErrors.length > 0 ? accountErrors.slice(0, 3).join('; ') : null,
        finished_at: new Date().toISOString(),
      })
      .where(eq(syncLogs.id, syncLog.id));

    return {
      ok: true,
      syncLogId: syncLog.id,
      accountsScanned: uniqueAccounts.length,
      adsScanned: totalAdsScanned,
      uepShortCodesFound: mergedByShortCode.size,
      uepCaptionKeysFound: totalUepCaptionKeys,
      videosMatched,
      matchedVideoIds,
      errors: accountErrors,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await db
      .update(syncLogs)
      .set({
        status: 'failed',
        error_message: message,
        finished_at: new Date().toISOString(),
      })
      .where(eq(syncLogs.id, syncLog.id));
    throw err;
  }
}

export async function syncTikTokAdLabels(
  db: AppDb,
  env: Env,
  options: { triggerType?: SyncTriggerType; brandIds?: number[] } = {},
) {
  if (!env.TIKTOK_ADS_ACCESS_TOKEN) {
    throw new Error(
      'TIKTOK_ADS_ACCESS_TOKEN is not configured on this Worker',
    );
  }

  const nowIso = new Date().toISOString();
  const triggerType = options.triggerType ?? 'manual';

  let targetBrands = await db
    .select()
    .from(brands)
    .where(eq(brands.is_active, 1));

  if (options.brandIds && options.brandIds.length > 0) {
    const idSet = new Set(options.brandIds);
    targetBrands = targetBrands.filter((b) => idSet.has(b.id));
  }

  const advertiserSet = new Set<string>();
  const linkedBrandCount = targetBrands.filter((b) => {
    const ids = parseTikTokAdvertiserIds(b.tiktok_advertiser_ids);
    ids.forEach((id) => advertiserSet.add(id));
    return ids.length > 0;
  }).length;

  const uniqueAdvertisers = Array.from(advertiserSet);
  if (uniqueAdvertisers.length === 0) {
    return {
      ok: true,
      advertisersScanned: 0,
      adsScanned: 0,
      authorizedScanned: 0,
      sparkItemsFound: 0,
      videosMatched: 0,
      matchedVideoIds: [] as string[],
      errors: [] as string[],
      message: 'No TikTok Advertiser IDs configured on active brands',
    };
  }

  const insertedLog = await db
    .insert(syncLogs)
    .values({
      platform: 'tiktok',
      provider: 'tiktok_business',
      trigger_type: triggerType,
      apify_run_id: `${uniqueAdvertisers.length} advertisers`,
      status: 'running',
      brands_targeted: linkedBrandCount,
      items_fetched: 0,
      estimated_cost_usd: 0,
      started_at: nowIso,
    })
    .returning();
  const syncLog = insertedLog[0];

  try {
    const mergedByItemId = new Map<string, DetectedTikTokSparkPost>();
    let totalAdsScanned = 0;
    let totalAuthorizedScanned = 0;
    const accountErrors: string[] = [];

    // Dynamically cap pages/account so total fetch() calls stay safely under
    // Cloudflare Workers' 50-subrequest limit even if 20+ Advertisers are linked.
    const includeAuthorizedVideos = uniqueAdvertisers.length <= 20;
    const subrequestBudgetForAds = includeAuthorizedVideos
      ? Math.max(uniqueAdvertisers.length, 40 - uniqueAdvertisers.length)
      : 42;
    const maxAdPages = Math.max(
      1,
      Math.min(3, Math.floor(subrequestBudgetForAds / Math.max(1, uniqueAdvertisers.length))),
    );

    const CONCURRENCY = 5;
    let nextIdx = 0;
    const results: Array<
      Awaited<ReturnType<TikTokAdsProvider['scanAdvertiserForSparkAds']>>
    > = [];

    const runWorker = async () => {
      while (nextIdx < uniqueAdvertisers.length) {
        const advId = uniqueAdvertisers[nextIdx++];
        const res = await tiktokAdsProvider.scanAdvertiserForSparkAds(
          advId,
          env,
          { maxAdPages, includeAuthorizedVideos },
        );
        results.push(res);
      }
    };

    await Promise.all(
      Array.from(
        { length: Math.min(CONCURRENCY, uniqueAdvertisers.length) },
        () => runWorker(),
      ),
    );

    for (const res of results) {
      totalAdsScanned += res.adsScanned;
      totalAuthorizedScanned += res.authorizedScanned;
      if (res.error) {
        accountErrors.push(`${res.advertiserId}: ${res.error}`);
      }
      for (const [itemId, info] of res.byItemId.entries()) {
        const prev = mergedByItemId.get(itemId);
        if (
          !prev ||
          info.status === 'ACTIVE' ||
          (prev.status === 'AUTHORIZED' && info.status === 'PAUSED')
        ) {
          mergedByItemId.set(itemId, info);
        }
      }
    }

    // Exact match against existing TikTok videos in D1 (video_id === tiktok_item_id)
    const tkVideos = await db
      .select({
        video_id: videos.video_id,
        ad_source: videos.ad_source,
        ad_detected_at: videos.ad_detected_at,
      })
      .from(videos)
      .where(eq(videos.platform, 'tiktok'));

    let videosMatched = 0;
    const matchedVideoIds: string[] = [];

    for (const v of tkVideos) {
      const hit = mergedByItemId.get(v.video_id);
      if (!hit) continue;

      videosMatched++;
      matchedVideoIds.push(v.video_id);

      await db
        .update(videos)
        .set({
          is_ad: 1,
          ad_source: v.ad_source === 'manual' ? 'manual' : 'tiktok_spark',
          ad_status: hit.status,
          ad_detected_at: v.ad_detected_at ?? nowIso,
        })
        .where(eq(videos.video_id, v.video_id));
    }

    await db
      .update(syncLogs)
      .set({
        status: 'success',
        items_fetched: videosMatched,
        estimated_cost_usd: 0,
        error_message:
          accountErrors.length > 0 ? accountErrors.slice(0, 3).join('; ') : null,
        finished_at: new Date().toISOString(),
      })
      .where(eq(syncLogs.id, syncLog.id));

    return {
      ok: true,
      syncLogId: syncLog.id,
      advertisersScanned: uniqueAdvertisers.length,
      adsScanned: totalAdsScanned,
      authorizedScanned: totalAuthorizedScanned,
      sparkItemsFound: mergedByItemId.size,
      videosMatched,
      matchedVideoIds,
      errors: accountErrors,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await db
      .update(syncLogs)
      .set({
        status: 'failed',
        error_message: message,
        finished_at: new Date().toISOString(),
      })
      .where(eq(syncLogs.id, syncLog.id));
    throw err;
  }
}

export async function setVideoAdLabel(
  db: AppDb,
  videoId: string,
  isAd: boolean,
) {
  const existing = await db
    .select()
    .from(videos)
    .where(eq(videos.video_id, videoId));

  if (existing.length === 0) {
    return null;
  }

  const row = existing[0];
  const nowIso = new Date().toISOString();
  const source = isAd
    ? row.platform === 'tiktok'
      ? 'tiktok_spark'
      : 'manual'
    : null;

  const updated = await db
    .update(videos)
    .set({
      is_ad: isAd ? 1 : 0,
      ad_source: source,
      ad_status: isAd ? 'MANUAL' : null,
      ad_detected_at: isAd ? (row.ad_detected_at ?? nowIso) : null,
    })
    .where(eq(videos.video_id, videoId))
    .returning();

  return updated[0];
}
