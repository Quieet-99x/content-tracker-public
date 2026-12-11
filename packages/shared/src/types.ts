export type PlatformType = 'tiktok' | 'instagram';
export type PlatformFilter = 'all' | PlatformType;
export type ContentType = 'video' | 'reel' | 'image' | 'carousel';
export type ContentTypeFilter = 'all' | ContentType;
export type AdFilter = 'all' | 'organic' | 'ads';
export type AdSourceType = 'meta_uep' | 'tiktok_spark' | 'manual';

export type SyncProviderType = 'apify' | 'mock' | 'meta_ads' | 'tiktok_business';
export type SyncTriggerType = 'cron' | 'manual' | 'mock';
export type SyncStatus = 'pending' | 'running' | 'success' | 'failed';
export type PerformanceTier = 'outperformer' | 'normal' | 'underperformer';
export type DurationBucket = 'short' | 'medium' | 'long';
export type VideoSortField =
  | 'er'
  | 'views'
  | 'likes'
  | 'saves'
  | 'shares'
  | 'comments'
  | 'published_at'
  | 'views_delta';
export type TopVideoMetric = 'er' | 'views' | 'saves' | 'shares';

export interface Brand {
  id: number;
  brand_name: string;
  tiktok_username: string;
  avatar_url: string | null;
  instagram_username: string | null;
  instagram_avatar_url: string | null;
  instagram_enabled: number;
  instagram_last_synced_at: string | null;
  meta_ad_account_ids: string | null;
  tiktok_advertiser_ids: string | null;
  is_active: number;
  sync_interval_days: number;
  videos_per_sync: number;
  last_synced_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface BrandWithStats extends Brand {
  latest_followers: number;
  latest_total_likes: number;
  latest_total_videos: number;
  verified: boolean;
  next_sync_due_at: string | null;
  latest_ig_followers: number;
  latest_ig_posts: number;
  ig_verified: boolean;
  ig_next_sync_due_at: string | null;
}

export interface CreateBrandInput {
  brand_name: string;
  tiktok_username: string;
  instagram_username?: string | null;
  instagram_enabled?: boolean;
  meta_ad_account_ids?: string | null;
  tiktok_advertiser_ids?: string | null;
  sync_interval_days?: number;
  videos_per_sync?: number;
  is_active?: boolean;
}

export interface UpdateBrandInput {
  brand_name?: string;
  tiktok_username?: string;
  instagram_username?: string | null;
  instagram_enabled?: boolean;
  meta_ad_account_ids?: string | null;
  tiktok_advertiser_ids?: string | null;
  sync_interval_days?: number;
  videos_per_sync?: number;
  is_active?: boolean;
}

export interface SyncLog {
  id: number;
  platform: PlatformType;
  provider: SyncProviderType;
  trigger_type: SyncTriggerType;
  apify_run_id: string | null;
  status: SyncStatus;
  brands_targeted: number;
  items_fetched: number;
  estimated_cost_usd: number;
  error_message: string | null;
  started_at: string;
  finished_at: string | null;
}

export interface PlatformQuotaBreakdown {
  items: number;
  costUsd: number;
}

export interface SyncQuota {
  month: string;
  items_fetched: number;
  estimated_cost_usd: number;
  totalCostUsd: number;
  limitUsd: number;
  free_tier_limit_usd: number;
  usage_pct: number;
  cost_per_1k_usd: number;
  ig_cost_per_1k_usd: number;
  next_auto_sync_at: string | null;
  active_brands_count: number;
  instagram_enabled_brands_count: number;
  estimated_items_per_sync: number;
  byPlatform: {
    tiktok: PlatformQuotaBreakdown;
    instagram: PlatformQuotaBreakdown;
  };
}

export interface ProfileSnapshot {
  id: number;
  brand_id: number;
  platform: PlatformType;
  sync_log_id: number;
  followers: number;
  following: number;
  total_likes: number;
  total_videos: number;
  verified: number;
  bio: string | null;
  synced_at: string;
}

export interface VideoWithAnalytics {
  video_id: string;
  brand_id: number;
  platform: PlatformType;
  content_type: ContentType;
  brand_name: string;
  tiktok_username: string;
  instagram_username: string | null;
  brand_avatar_url: string | null;
  caption: string | null;
  video_url: string;
  cover_url: string | null;
  duration_sec: number;
  duration_bucket: DurationBucket;
  music_name: string | null;
  music_author: string | null;
  hashtags: string[];
  published_at: string;
  latest_views: number;
  latest_likes: number;
  latest_comments: number;
  latest_shares: number;
  latest_saves: number;
  latest_er: number;
  latest_er_by_followers: number;
  erBasis: 'views' | 'followers';
  latest_save_rate: number;
  latest_share_rate: number;
  prev_views: number | null;
  views_delta: number | null;
  last_synced_at: string;
  brandAvgViews: number;
  performanceTier: PerformanceTier;
  is_ad: boolean;
  ad_source: AdSourceType | null;
  ad_status: string | null;
  ad_detected_at: string | null;
}

export interface OverviewKpis {
  totalFollowers: number;
  followerGrowth: number;
  followerGrowthPct: number;
  totalViews: number;
  avgEr: number;
  totalVideos: number;
  avgViewsPerVideo: number;
  isBaseline: boolean;
}

export interface ProfileGrowthItem {
  brandId: number;
  platform: PlatformType;
  brandName: string;
  username: string;
  avatarUrl: string | null;
  startFollowers: number;
  endFollowers: number;
  netGrowth: number;
  growthPct: number;
  likesGrowth: number;
  videosPublished: number;
  isBaseline: boolean;
}

export interface TrendPoint {
  date: string;
  brandId: number;
  platform: PlatformType;
  brandName: string;
  username: string;
  followers: number;
  totalLikes: number;
  cumulativeViews: number;
}

export interface OverviewResponse {
  kpis: OverviewKpis;
  profileGrowthLeaderboard: ProfileGrowthItem[];
  trendSeries: TrendPoint[];
  topVideos: VideoWithAnalytics[];
  lastSyncedAt: string | null;
}

export interface VideosQueryResponse {
  items: VideoWithAnalytics[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface DurationStat {
  bucket: DurationBucket;
  label: string;
  videoCount: number;
  avgViews: number;
  avgEr: number;
}

export interface DayOfWeekStat {
  dayIndex: number; // 0 = Mon .. 6 = Sun
  dayName: string;
  videoCount: number;
  avgViews: number;
  avgEr: number;
}

export interface PlatformSplitMetrics {
  enabled: boolean;
  username: string | null;
  followers: number;
  followerGrowth: number;
  followerGrowthPct: number;
  totalContent: number;
  totalViews: number;
  avgViews: number;
  avgEr: number;
  avgLikes: number;
  avgComments: number;
  isBaseline: boolean;
}

export interface BrandCrossPlatformSplit {
  brandId: number;
  brandName: string;
  tiktok: PlatformSplitMetrics;
  instagram: PlatformSplitMetrics;
}

export interface BrandComparisonItem {
  brandId: number;
  brandName: string;
  username: string;
  instagramUsername: string | null;
  avatarUrl: string | null;
  followers: number;
  followerGrowth: number;
  followerGrowthPct: number;
  videoCount: number;
  totalViews: number;
  avgViews: number;
  avgEr: number;
  avgSaveRate: number;
  avgShareRate: number;
  postingFrequencyPerWeek: number;
  durationBreakdown: DurationStat[];
  dayOfWeekBreakdown: DayOfWeekStat[];
}

export interface BrandCompareResponse {
  brands: BrandComparisonItem[];
  aggregateDayOfWeek: DayOfWeekStat[];
  aggregateDuration: DurationStat[];
  crossPlatformSplits: BrandCrossPlatformSplit[];
}
