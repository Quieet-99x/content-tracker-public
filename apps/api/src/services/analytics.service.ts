import { and, asc, desc, eq, gte, inArray, lte } from 'drizzle-orm';
import {
  getDurationBucket,
  getPerformanceTier,
  parseHashtagsJson,
  round2,
  type AdFilter,
  type AdSourceType,
  type BrandCompareResponse,
  type BrandComparisonItem,
  type BrandCrossPlatformSplit,
  type ContentType,
  type ContentTypeFilter,
  type DayOfWeekStat,
  type DurationBucket,
  type DurationStat,
  type OverviewResponse,
  type PerformanceTier,
  type PlatformFilter,
  type PlatformSplitMetrics,
  type PlatformType,
  type ProfileGrowthItem,
  type TopVideoMetric,
  type TrendPoint,
  type VideoSortField,
  type VideosQueryResponse,
  type VideoWithAnalytics,
} from '@tiktok-workspace/shared';
import type { AppDb } from '../db';
import { brands, profileSnapshots, videos } from '../db/schema';

export interface BaseAnalyticsFilter {
  brandIds?: number[];
  platform?: PlatformFilter;
  adFilter?: AdFilter;
  from?: string;
  to?: string;
}

export interface VideosAnalyticsFilter extends BaseAnalyticsFilter {
  contentType?: ContentTypeFilter;
  sortBy?: VideoSortField;
  order?: 'asc' | 'desc';
  duration?: 'all' | DurationBucket;
  tier?: 'all' | PerformanceTier;
  search?: string;
  page?: number;
  limit?: number;
}

const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DURATION_META: Array<{ bucket: DurationBucket; label: string }> = [
  { bucket: 'short', label: 'Short (<15s)' },
  { bucket: 'medium', label: 'Medium (15-60s)' },
  { bucket: 'long', label: 'Long (>60s)' },
];

export function normalizeDateRange(from?: string, to?: string): {
  fromIso: string | null;
  toIso: string | null;
  daysSpan: number;
} {
  const fromIso = from
    ? from.length === 10
      ? `${from}T00:00:00.000Z`
      : from
    : null;
  const toIso = to
    ? to.length === 10
      ? `${to}T23:59:59.999Z`
      : to
    : null;

  let daysSpan = 30;
  if (fromIso && toIso) {
    const startMs = Date.parse(fromIso);
    const endMs = Date.parse(toIso);
    if (!Number.isNaN(startMs) && !Number.isNaN(endMs) && endMs >= startMs) {
      daysSpan = Math.max(1, Math.ceil((endMs - startMs) / (1000 * 60 * 60 * 24)));
    }
  }
  return { fromIso, toIso, daysSpan };
}

export function parseBrandIdsParam(raw?: string): number[] | undefined {
  if (!raw || raw.trim() === '') return undefined;
  const ids = raw
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isInteger(n) && n > 0);
  return ids.length > 0 ? ids : undefined;
}

export function parsePlatformParam(raw?: string): PlatformFilter {
  if (raw === 'tiktok' || raw === 'instagram') return raw;
  return 'all';
}

export function parseAdFilterParam(raw?: string): AdFilter {
  if (raw === 'organic' || raw === 'ads') return raw;
  return 'all';
}

export function parseContentTypeParam(raw?: string): ContentTypeFilter {
  if (
    raw === 'video' ||
    raw === 'reel' ||
    raw === 'image' ||
    raw === 'carousel'
  ) {
    return raw;
  }
  return 'all';
}

async function resolveTargetBrands(db: AppDb, brandIds?: number[]) {
  if (brandIds && brandIds.length > 0) {
    return db
      .select()
      .from(brands)
      .where(inArray(brands.id, brandIds))
      .orderBy(asc(brands.id));
  }
  return db
    .select()
    .from(brands)
    .where(eq(brands.is_active, 1))
    .orderBy(asc(brands.id));
}

async function fetchVideosWithBrandAvg(
  db: AppDb,
  targetBrands: Array<typeof brands.$inferSelect>,
  fromIso: string | null,
  toIso: string | null,
  platform: PlatformFilter = 'all',
  adFilter: AdFilter = 'all',
): Promise<VideoWithAnalytics[]> {
  if (targetBrands.length === 0) return [];

  const brandMap = new Map(targetBrands.map((b) => [b.id, b]));
  const brandIds = targetBrands.map((b) => b.id);

  const conditions = [inArray(videos.brand_id, brandIds)];
  if (platform !== 'all') conditions.push(eq(videos.platform, platform));
  if (adFilter === 'organic') conditions.push(eq(videos.is_ad, 0));
  if (adFilter === 'ads') conditions.push(eq(videos.is_ad, 1));
  if (fromIso) conditions.push(gte(videos.published_at, fromIso));
  if (toIso) conditions.push(lte(videos.published_at, toIso));

  const rows = await db
    .select()
    .from(videos)
    .where(and(...conditions))
    .orderBy(desc(videos.published_at));

  // Anti-Bias Benchmark: compute averages separately per (brand_id, platform, is_ad)
  // so boosted Ads/UEP views never skew Organic WIN/BAD performance tiers!
  const viewStats = new Map<string, { sum: number; count: number }>();
  const staticStats = new Map<string, { sum: number; count: number }>();

  for (const row of rows) {
    const plat: PlatformType =
      row.platform === 'instagram' ? 'instagram' : 'tiktok';
    const cType = (row.content_type || 'video') as ContentType;
    const isAdFlag = row.is_ad === 1 ? 1 : 0;
    const isStaticIg =
      plat === 'instagram' && (cType === 'image' || cType === 'carousel');

    if (isStaticIg) {
      const key = `${row.brand_id}:instagram_static:${isAdFlag}`;
      const entry = staticStats.get(key) ?? { sum: 0, count: 0 };
      entry.sum += row.latest_likes + row.latest_comments;
      entry.count += 1;
      staticStats.set(key, entry);
    } else {
      const key = `${row.brand_id}:${plat}:${isAdFlag}`;
      const entry = viewStats.get(key) ?? { sum: 0, count: 0 };
      entry.sum += row.latest_views;
      entry.count += 1;
      viewStats.set(key, entry);
    }
  }

  return rows.map((row) => {
    const brand = brandMap.get(row.brand_id);
    const plat: PlatformType =
      row.platform === 'instagram' ? 'instagram' : 'tiktok';
    const cType = (row.content_type || 'video') as ContentType;
    const isAdFlag = row.is_ad === 1 ? 1 : 0;
    const isStaticIg =
      plat === 'instagram' && (cType === 'image' || cType === 'carousel');

    let baselineAvg = 0;
    let performanceTier: PerformanceTier = 'normal';

    if (isStaticIg) {
      const stat = staticStats.get(`${row.brand_id}:instagram_static:${isAdFlag}`);
      baselineAvg =
        stat && stat.count > 0 ? round2(stat.sum / stat.count) : 0;
      performanceTier = getPerformanceTier(
        row.latest_likes + row.latest_comments,
        baselineAvg,
      );
    } else {
      const stat = viewStats.get(`${row.brand_id}:${plat}:${isAdFlag}`);
      baselineAvg =
        stat && stat.count > 0 ? round2(stat.sum / stat.count) : 0;
      performanceTier = getPerformanceTier(row.latest_views, baselineAvg);
    }

    const erBasis: 'views' | 'followers' =
      plat === 'instagram' && (isStaticIg || row.latest_views <= 0)
        ? 'followers'
        : 'views';

    return {
      video_id: row.video_id,
      brand_id: row.brand_id,
      platform: plat,
      content_type: cType,
      brand_name: brand?.brand_name ?? 'Unknown Brand',
      tiktok_username: brand?.tiktok_username ?? 'unknown',
      instagram_username: brand?.instagram_username ?? null,
      brand_avatar_url:
        plat === 'instagram'
          ? (brand?.instagram_avatar_url ?? brand?.avatar_url ?? null)
          : (brand?.avatar_url ?? null),
      caption: row.caption,
      video_url: row.video_url,
      cover_url: row.cover_url,
      duration_sec: row.duration_sec,
      duration_bucket: getDurationBucket(row.duration_sec),
      music_name: row.music_name,
      music_author: row.music_author,
      hashtags: parseHashtagsJson(row.hashtags_json),
      published_at: row.published_at,
      latest_views: row.latest_views,
      latest_likes: row.latest_likes,
      latest_comments: row.latest_comments,
      latest_shares: row.latest_shares,
      latest_saves: row.latest_saves,
      latest_er: row.latest_er,
      latest_er_by_followers: row.latest_er_by_followers,
      erBasis,
      latest_save_rate: row.latest_save_rate,
      latest_share_rate: row.latest_share_rate,
      prev_views: row.prev_views,
      views_delta: row.views_delta,
      last_synced_at: row.last_synced_at,
      brandAvgViews: baselineAvg,
      performanceTier,
      is_ad: row.is_ad === 1,
      ad_source: (row.ad_source as AdSourceType | null) ?? null,
      ad_status: row.ad_status ?? null,
      ad_detected_at: row.ad_detected_at ?? null,
    };
  });
}

function getMondayBasedDayIndex(isoDate: string): number {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return 0;
  return (date.getUTCDay() + 6) % 7;
}

function buildDurationBreakdown(list: VideoWithAnalytics[]): DurationStat[] {
  // Duration buckets apply to video & reel items (exclude 0-sec static images/carousels)
  const videoLike = list.filter(
    (v) => v.content_type === 'video' || v.content_type === 'reel',
  );
  return DURATION_META.map(({ bucket, label }) => {
    const matching = videoLike.filter((v) => v.duration_bucket === bucket);
    const count = matching.length;
    const avgViews =
      count > 0
        ? Math.round(
            matching.reduce((sum, v) => sum + v.latest_views, 0) / count,
          )
        : 0;
    const avgEr =
      count > 0
        ? round2(matching.reduce((sum, v) => sum + v.latest_er, 0) / count)
        : 0;
    return {
      bucket,
      label,
      videoCount: count,
      avgViews,
      avgEr,
    };
  });
}

function buildDayOfWeekBreakdown(list: VideoWithAnalytics[]): DayOfWeekStat[] {
  return DAY_NAMES.map((dayName, dayIndex) => {
    const matching = list.filter(
      (v) => getMondayBasedDayIndex(v.published_at) === dayIndex,
    );
    const count = matching.length;
    const withViews = matching.filter(
      (v) => v.content_type === 'video' || v.content_type === 'reel',
    );
    const avgViews =
      withViews.length > 0
        ? Math.round(
            withViews.reduce((sum, v) => sum + v.latest_views, 0) /
              withViews.length,
          )
        : 0;
    const avgEr =
      count > 0
        ? round2(matching.reduce((sum, v) => sum + v.latest_er, 0) / count)
        : 0;
    return {
      dayIndex,
      dayName,
      videoCount: count,
      avgViews,
      avgEr,
    };
  });
}

function computeSnapshotMetrics(
  snaps: Array<typeof profileSnapshots.$inferSelect>,
  fromIso: string | null,
  toIso: string | null,
) {
  const snapsInRange = snaps.filter((s) => {
    if (fromIso && s.synced_at < fromIso) return false;
    if (toIso && s.synced_at > toIso) return false;
    return true;
  });

  let effectiveSnaps = snapsInRange;
  if (effectiveSnaps.length === 0 && snaps.length > 0) {
    const priorSnaps = toIso
      ? snaps.filter((s) => s.synced_at <= toIso)
      : snaps;
    if (priorSnaps.length > 0) {
      effectiveSnaps = [priorSnaps[priorSnaps.length - 1]];
    }
  }

  const first = effectiveSnaps[0];
  const last = effectiveSnaps[effectiveSnaps.length - 1];
  const isBaseline = effectiveSnaps.length <= 1;

  const startFollowers = first?.followers ?? 0;
  const endFollowers = last?.followers ?? 0;
  const netGrowth = isBaseline ? 0 : endFollowers - startFollowers;
  const growthPct =
    !isBaseline && startFollowers > 0
      ? round2((netGrowth / startFollowers) * 100)
      : 0;
  const likesGrowth = isBaseline
    ? 0
    : (last?.total_likes ?? 0) - (first?.total_likes ?? 0);

  return {
    effectiveSnaps,
    startFollowers,
    endFollowers,
    netGrowth,
    growthPct,
    likesGrowth,
    isBaseline,
  };
}

export async function getOverviewAnalytics(
  db: AppDb,
  params: BaseAnalyticsFilter & { topBy?: TopVideoMetric },
): Promise<OverviewResponse> {
  const targetBrands = await resolveTargetBrands(db, params.brandIds);
  const platform: PlatformFilter = params.platform ?? 'all';
  const { fromIso, toIso } = normalizeDateRange(params.from, params.to);

  if (targetBrands.length === 0) {
    return {
      kpis: {
        totalFollowers: 0,
        followerGrowth: 0,
        followerGrowthPct: 0,
        totalViews: 0,
        avgEr: 0,
        totalVideos: 0,
        avgViewsPerVideo: 0,
        isBaseline: true,
      },
      profileGrowthLeaderboard: [],
      trendSeries: [],
      topVideos: [],
      lastSyncedAt: null,
    };
  }

  const brandIds = targetBrands.map((b) => b.id);
  const snapConditions = [inArray(profileSnapshots.brand_id, brandIds)];
  if (platform !== 'all') {
    snapConditions.push(eq(profileSnapshots.platform, platform));
  }

  const allSnapshots = await db
    .select()
    .from(profileSnapshots)
    .where(and(...snapConditions))
    .orderBy(asc(profileSnapshots.synced_at));

  const enrichedVideos = await fetchVideosWithBrandAvg(
    db,
    targetBrands,
    fromIso,
    toIso,
    platform,
    params.adFilter ?? 'all',
  );

  // Content counts & views per (brand_id, platform)
  const contentCountByKey = new Map<string, number>();
  const viewsSumByKey = new Map<string, number>();
  for (const v of enrichedVideos) {
    const key = `${v.brand_id}:${v.platform}`;
    contentCountByKey.set(key, (contentCountByKey.get(key) ?? 0) + 1);
    viewsSumByKey.set(key, (viewsSumByKey.get(key) ?? 0) + v.latest_views);
  }

  const platformsToInspect: PlatformType[] =
    platform === 'all' ? ['tiktok', 'instagram'] : [platform];

  const leaderboard: ProfileGrowthItem[] = [];
  const trendSeries: TrendPoint[] = [];

  let totalStartFollowers = 0;
  let totalEndFollowers = 0;
  let allBaseline = true;

  for (const brand of targetBrands) {
    for (const plat of platformsToInspect) {
      const brandPlatSnaps = allSnapshots.filter(
        (s) => s.brand_id === brand.id && s.platform === plat,
      );
      const countKey = `${brand.id}:${plat}`;
      const contentCount = contentCountByKey.get(countKey) ?? 0;

      // Skip Instagram entry if brand hasn't enabled IG and has no IG data yet
      if (
        plat === 'instagram' &&
        brand.instagram_enabled === 0 &&
        brandPlatSnaps.length === 0 &&
        contentCount === 0
      ) {
        continue;
      }

      const snapMetrics = computeSnapshotMetrics(brandPlatSnaps, fromIso, toIso);
      if (!snapMetrics.isBaseline) allBaseline = false;

      totalStartFollowers += snapMetrics.startFollowers;
      totalEndFollowers += snapMetrics.endFollowers;

      leaderboard.push({
        brandId: brand.id,
        platform: plat,
        brandName: brand.brand_name,
        username:
          plat === 'instagram'
            ? (brand.instagram_username ?? brand.tiktok_username)
            : brand.tiktok_username,
        avatarUrl:
          plat === 'instagram'
            ? (brand.instagram_avatar_url ?? brand.avatar_url)
            : brand.avatar_url,
        startFollowers: snapMetrics.startFollowers,
        endFollowers: snapMetrics.endFollowers,
        netGrowth: snapMetrics.netGrowth,
        growthPct: snapMetrics.growthPct,
        likesGrowth: snapMetrics.likesGrowth,
        videosPublished: contentCount,
        isBaseline: snapMetrics.isBaseline,
      });

      const byDate = new Map<string, typeof profileSnapshots.$inferSelect>();
      for (const snap of snapMetrics.effectiveSnaps) {
        const dateKey = snap.synced_at.slice(0, 10);
        byDate.set(dateKey, snap);
      }

      for (const [dateKey, snap] of byDate.entries()) {
        trendSeries.push({
          date: dateKey,
          brandId: brand.id,
          platform: plat,
          brandName: brand.brand_name,
          username:
            plat === 'instagram'
              ? (brand.instagram_username ?? brand.tiktok_username)
              : brand.tiktok_username,
          followers: snap.followers,
          totalLikes: snap.total_likes,
          cumulativeViews: viewsSumByKey.get(countKey) ?? 0,
        });
      }
    }
  }

  leaderboard.sort((a, b) => b.netGrowth - a.netGrowth);
  trendSeries.sort((a, b) => a.date.localeCompare(b.date));

  const totalVideos = enrichedVideos.length;
  const viewBearingItems = enrichedVideos.filter(
    (v) => v.content_type === 'video' || v.content_type === 'reel',
  );
  const totalViews = viewBearingItems.reduce((s, v) => s + v.latest_views, 0);
  const avgEr =
    totalVideos > 0
      ? round2(
          enrichedVideos.reduce((s, v) => s + v.latest_er, 0) / totalVideos,
        )
      : 0;
  const avgViewsPerVideo =
    viewBearingItems.length > 0
      ? Math.round(totalViews / viewBearingItems.length)
      : 0;

  const followerGrowth = allBaseline
    ? 0
    : totalEndFollowers - totalStartFollowers;
  const followerGrowthPct =
    !allBaseline && totalStartFollowers > 0
      ? round2((followerGrowth / totalStartFollowers) * 100)
      : 0;

  const topBy = params.topBy ?? 'er';
  const topVideos = [...enrichedVideos]
    .sort((a, b) => {
      switch (topBy) {
        case 'views':
          return b.latest_views - a.latest_views;
        case 'saves':
          return b.latest_saves - a.latest_saves;
        case 'shares':
          return b.latest_shares - a.latest_shares;
        case 'er':
        default:
          return b.latest_er - a.latest_er;
      }
    })
    .slice(0, 5);

  const syncedTimestamps: string[] = [];
  for (const b of targetBrands) {
    if (platform !== 'instagram' && b.last_synced_at) {
      syncedTimestamps.push(b.last_synced_at);
    }
    if (platform !== 'tiktok' && b.instagram_last_synced_at) {
      syncedTimestamps.push(b.instagram_last_synced_at);
    }
  }
  const lastSyncedAt = syncedTimestamps.sort().pop() ?? null;

  return {
    kpis: {
      totalFollowers: totalEndFollowers,
      followerGrowth,
      followerGrowthPct,
      totalViews,
      avgEr,
      totalVideos,
      avgViewsPerVideo,
      isBaseline: allBaseline,
    },
    profileGrowthLeaderboard: leaderboard,
    trendSeries,
    topVideos,
    lastSyncedAt,
  };
}

export async function getVideosAnalytics(
  db: AppDb,
  params: VideosAnalyticsFilter,
): Promise<VideosQueryResponse> {
  const targetBrands = await resolveTargetBrands(db, params.brandIds);
  const platform: PlatformFilter = params.platform ?? 'all';
  const { fromIso, toIso } = normalizeDateRange(params.from, params.to);

  let items = await fetchVideosWithBrandAvg(
    db,
    targetBrands,
    fromIso,
    toIso,
    platform,
    params.adFilter ?? 'all',
  );

  if (params.contentType && params.contentType !== 'all') {
    items = items.filter((v) => v.content_type === params.contentType);
  }

  if (params.duration && params.duration !== 'all') {
    items = items.filter(
      (v) =>
        (v.content_type === 'video' || v.content_type === 'reel') &&
        v.duration_bucket === params.duration,
    );
  }

  if (params.tier && params.tier !== 'all') {
    items = items.filter((v) => v.performanceTier === params.tier);
  }

  if (params.search && params.search.trim() !== '') {
    const q = params.search.trim().toLowerCase();
    items = items.filter((v) => {
      const captionMatch = (v.caption ?? '').toLowerCase().includes(q);
      const musicMatch = (v.music_name ?? '').toLowerCase().includes(q);
      const musicAuthorMatch = (v.music_author ?? '').toLowerCase().includes(q);
      const brandMatch =
        v.brand_name.toLowerCase().includes(q) ||
        v.tiktok_username.toLowerCase().includes(q) ||
        (v.instagram_username ?? '').toLowerCase().includes(q);
      const hashtagMatch = v.hashtags.some((h) => h.toLowerCase().includes(q));
      return (
        captionMatch ||
        musicMatch ||
        musicAuthorMatch ||
        brandMatch ||
        hashtagMatch
      );
    });
  }

  const sortBy = params.sortBy ?? 'er';
  const dir = params.order === 'asc' ? 1 : -1;

  items.sort((a, b) => {
    switch (sortBy) {
      case 'views':
        return (a.latest_views - b.latest_views) * dir;
      case 'likes':
        return (a.latest_likes - b.latest_likes) * dir;
      case 'comments':
        return (a.latest_comments - b.latest_comments) * dir;
      case 'shares':
        return (a.latest_shares - b.latest_shares) * dir;
      case 'saves':
        return (a.latest_saves - b.latest_saves) * dir;
      case 'views_delta':
        return ((a.views_delta ?? -Infinity) - (b.views_delta ?? -Infinity)) * dir;
      case 'published_at':
        return a.published_at.localeCompare(b.published_at) * dir;
      case 'er':
      default:
        return (a.latest_er - b.latest_er) * dir;
    }
  });

  const total = items.length;
  const page = Math.max(1, params.page ?? 1);
  const limit = Math.min(200, Math.max(1, params.limit ?? 25));
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const offset = (page - 1) * limit;

  return {
    items: items.slice(offset, offset + limit),
    total,
    page,
    limit,
    totalPages,
  };
}

function escapeCsvCell(val: string | number | null | undefined): string {
  if (val === null || val === undefined) return '';
  const str = String(val);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function exportVideosCsv(
  db: AppDb,
  params: VideosAnalyticsFilter,
): Promise<string> {
  const result = await getVideosAnalytics(db, {
    ...params,
    page: 1,
    limit: 5000,
  });

  const headers = [
    'video_id',
    'platform',
    'content_type',
    'is_ad',
    'ad_source',
    'ad_status',
    'brand_name',
    'username',
    'published_at',
    'duration_sec',
    'duration_bucket',
    'views',
    'views_delta',
    'likes',
    'comments',
    'shares',
    'saves',
    'er_pct',
    'er_basis',
    'er_by_followers_pct',
    'save_rate_pct',
    'share_rate_pct',
    'performance_tier',
    'hashtags',
    'music_name',
    'caption',
    'video_url',
  ];

  const rows = result.items.map((v) => {
    const isIg = v.platform === 'instagram';
    const isStatic = v.content_type === 'image' || v.content_type === 'carousel';
    return [
      v.video_id,
      v.platform,
      v.content_type,
      v.is_ad ? 'ADS' : 'ORGANIC',
      v.ad_source ?? '',
      v.ad_status ?? '',
      v.brand_name,
      `@${isIg ? (v.instagram_username ?? v.tiktok_username) : v.tiktok_username}`,
      v.published_at,
      isStatic ? '' : v.duration_sec,
      isStatic ? '' : v.duration_bucket,
      isStatic ? '' : v.latest_views,
      isStatic ? '' : (v.views_delta ?? ''),
      v.latest_likes,
      v.latest_comments,
      isIg ? '' : v.latest_shares,
      isIg ? '' : v.latest_saves,
      v.latest_er,
      v.erBasis,
      v.latest_er_by_followers,
      isIg ? '' : v.latest_save_rate,
      isIg ? '' : v.latest_share_rate,
      v.performanceTier,
      v.hashtags.map((h) => `#${h}`).join(' '),
      v.music_name ?? '',
      v.caption ?? '',
      v.video_url,
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  return [headers.join(','), ...rows].join('\n');
}

function buildPlatformSplitMetrics(
  enabled: boolean,
  username: string | null,
  snaps: Array<typeof profileSnapshots.$inferSelect>,
  items: VideoWithAnalytics[],
  fromIso: string | null,
  toIso: string | null,
): PlatformSplitMetrics {
  const snapMetrics = computeSnapshotMetrics(snaps, fromIso, toIso);
  const totalContent = items.length;
  const viewItems = items.filter(
    (v) => v.content_type === 'video' || v.content_type === 'reel',
  );
  const totalViews = viewItems.reduce((s, v) => s + v.latest_views, 0);
  const avgViews =
    viewItems.length > 0 ? Math.round(totalViews / viewItems.length) : 0;
  const avgEr =
    totalContent > 0
      ? round2(items.reduce((s, v) => s + v.latest_er, 0) / totalContent)
      : 0;
  const avgLikes =
    totalContent > 0
      ? Math.round(items.reduce((s, v) => s + v.latest_likes, 0) / totalContent)
      : 0;
  const avgComments =
    totalContent > 0
      ? Math.round(
          items.reduce((s, v) => s + v.latest_comments, 0) / totalContent,
        )
      : 0;

  return {
    enabled,
    username,
    followers: snapMetrics.endFollowers,
    followerGrowth: snapMetrics.netGrowth,
    followerGrowthPct: snapMetrics.growthPct,
    totalContent,
    totalViews,
    avgViews,
    avgEr,
    avgLikes,
    avgComments,
    isBaseline: snapMetrics.isBaseline,
  };
}

export async function getBrandComparisonAnalytics(
  db: AppDb,
  params: BaseAnalyticsFilter,
): Promise<BrandCompareResponse> {
  const targetBrands = await resolveTargetBrands(db, params.brandIds);
  const platform: PlatformFilter = params.platform ?? 'all';
  const { fromIso, toIso, daysSpan } = normalizeDateRange(params.from, params.to);

  if (targetBrands.length === 0) {
    return {
      brands: [],
      aggregateDayOfWeek: buildDayOfWeekBreakdown([]),
      aggregateDuration: buildDurationBreakdown([]),
      crossPlatformSplits: [],
    };
  }

  const brandIds = targetBrands.map((b) => b.id);
  const allSnapshots = await db
    .select()
    .from(profileSnapshots)
    .where(inArray(profileSnapshots.brand_id, brandIds))
    .orderBy(asc(profileSnapshots.synced_at));

  const allVideosAcrossPlatforms = await fetchVideosWithBrandAvg(
    db,
    targetBrands,
    fromIso,
    toIso,
    'all',
    params.adFilter ?? 'all',
  );

  const filteredVideos =
    platform === 'all'
      ? allVideosAcrossPlatforms
      : allVideosAcrossPlatforms.filter((v) => v.platform === platform);

  const weeksSpan = Math.max(1 / 7, daysSpan / 7);

  const comparedBrands: BrandComparisonItem[] = targetBrands.map((brand) => {
    const brandVideos = filteredVideos.filter((v) => v.brand_id === brand.id);
    const platformsIncluded: PlatformType[] =
      platform === 'all' ? ['tiktok', 'instagram'] : [platform];

    let followers = 0;
    let startFollowers = 0;
    let anyMultiSnap = false;
    for (const p of platformsIncluded) {
      const snaps = allSnapshots.filter(
        (s) => s.brand_id === brand.id && s.platform === p,
      );
      if (snaps.length === 0) continue;
      const m = computeSnapshotMetrics(snaps, fromIso, toIso);
      followers += m.endFollowers;
      startFollowers += m.startFollowers;
      if (!m.isBaseline) anyMultiSnap = true;
    }

    const followerGrowth = anyMultiSnap ? followers - startFollowers : 0;
    const followerGrowthPct =
      anyMultiSnap && startFollowers > 0
        ? round2((followerGrowth / startFollowers) * 100)
        : 0;

    const count = brandVideos.length;
    const viewItems = brandVideos.filter(
      (v) => v.content_type === 'video' || v.content_type === 'reel',
    );
    const totalViews = viewItems.reduce((s, v) => s + v.latest_views, 0);
    const avgViews =
      viewItems.length > 0 ? Math.round(totalViews / viewItems.length) : 0;
    const avgEr =
      count > 0
        ? round2(brandVideos.reduce((s, v) => s + v.latest_er, 0) / count)
        : 0;
    const tiktokBrandVideos = brandVideos.filter((v) => v.platform === 'tiktok');
    const avgSaveRate =
      tiktokBrandVideos.length > 0
        ? round2(
            tiktokBrandVideos.reduce((s, v) => s + v.latest_save_rate, 0) /
              tiktokBrandVideos.length,
          )
        : 0;
    const avgShareRate =
      tiktokBrandVideos.length > 0
        ? round2(
            tiktokBrandVideos.reduce((s, v) => s + v.latest_share_rate, 0) /
              tiktokBrandVideos.length,
          )
        : 0;

    return {
      brandId: brand.id,
      brandName: brand.brand_name,
      username: brand.tiktok_username,
      instagramUsername: brand.instagram_username,
      avatarUrl: brand.avatar_url ?? brand.instagram_avatar_url,
      followers,
      followerGrowth,
      followerGrowthPct,
      videoCount: count,
      totalViews,
      avgViews,
      avgEr,
      avgSaveRate,
      avgShareRate,
      postingFrequencyPerWeek: round2(count / weeksSpan),
      durationBreakdown: buildDurationBreakdown(brandVideos),
      dayOfWeekBreakdown: buildDayOfWeekBreakdown(brandVideos),
    };
  });

  const crossPlatformSplits: BrandCrossPlatformSplit[] = targetBrands.map(
    (brand) => {
      const tkSnaps = allSnapshots.filter(
        (s) => s.brand_id === brand.id && s.platform === 'tiktok',
      );
      const igSnaps = allSnapshots.filter(
        (s) => s.brand_id === brand.id && s.platform === 'instagram',
      );
      const tkItems = allVideosAcrossPlatforms.filter(
        (v) => v.brand_id === brand.id && v.platform === 'tiktok',
      );
      const igItems = allVideosAcrossPlatforms.filter(
        (v) => v.brand_id === brand.id && v.platform === 'instagram',
      );

      return {
        brandId: brand.id,
        brandName: brand.brand_name,
        tiktok: buildPlatformSplitMetrics(
          brand.is_active === 1,
          brand.tiktok_username,
          tkSnaps,
          tkItems,
          fromIso,
          toIso,
        ),
        instagram: buildPlatformSplitMetrics(
          brand.instagram_enabled === 1 && Boolean(brand.instagram_username),
          brand.instagram_username,
          igSnaps,
          igItems,
          fromIso,
          toIso,
        ),
      };
    },
  );

  return {
    brands: comparedBrands,
    aggregateDayOfWeek: buildDayOfWeekBreakdown(filteredVideos),
    aggregateDuration: buildDurationBreakdown(filteredVideos),
    crossPlatformSplits,
  };
}
