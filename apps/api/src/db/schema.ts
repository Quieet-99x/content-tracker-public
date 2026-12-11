import {
  sqliteTable,
  integer,
  text,
  real,
  index,
} from 'drizzle-orm/sqlite-core';

export const brands = sqliteTable('brands', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  brand_name: text('brand_name').notNull(),
  tiktok_username: text('tiktok_username').notNull().unique(),
  avatar_url: text('avatar_url'),
  instagram_username: text('instagram_username'),
  instagram_avatar_url: text('instagram_avatar_url'),
  instagram_enabled: integer('instagram_enabled').notNull().default(0),
  instagram_last_synced_at: text('instagram_last_synced_at'),
  meta_ad_account_ids: text('meta_ad_account_ids'),
  tiktok_advertiser_ids: text('tiktok_advertiser_ids'),
  is_active: integer('is_active').notNull().default(1),
  sync_interval_days: integer('sync_interval_days').notNull().default(5),
  videos_per_sync: integer('videos_per_sync').notNull().default(12),
  last_synced_at: text('last_synced_at'),
  created_at: text('created_at').notNull(),
  updated_at: text('updated_at').notNull(),
});

export const syncLogs = sqliteTable('sync_logs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  platform: text('platform').notNull().default('tiktok'),
  provider: text('provider').notNull().default('apify'),
  trigger_type: text('trigger_type').notNull(),
  apify_run_id: text('apify_run_id'),
  status: text('status').notNull(),
  brands_targeted: integer('brands_targeted').notNull().default(0),
  items_fetched: integer('items_fetched').notNull().default(0),
  estimated_cost_usd: real('estimated_cost_usd').notNull().default(0),
  error_message: text('error_message'),
  started_at: text('started_at').notNull(),
  finished_at: text('finished_at'),
});

export const profileSnapshots = sqliteTable(
  'profile_snapshots',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    brand_id: integer('brand_id')
      .notNull()
      .references(() => brands.id, { onDelete: 'cascade' }),
    platform: text('platform').notNull().default('tiktok'),
    sync_log_id: integer('sync_log_id')
      .notNull()
      .references(() => syncLogs.id, { onDelete: 'cascade' }),
    followers: integer('followers').notNull().default(0),
    following: integer('following').notNull().default(0),
    total_likes: integer('total_likes').notNull().default(0),
    total_videos: integer('total_videos').notNull().default(0),
    verified: integer('verified').notNull().default(0),
    bio: text('bio'),
    synced_at: text('synced_at').notNull(),
  },
  (table) => [
    index('idx_profile_snapshots_brand_date').on(table.brand_id, table.synced_at),
    index('idx_profile_snapshots_brand_plat_date').on(
      table.brand_id,
      table.platform,
      table.synced_at,
    ),
  ],
);

export const videos = sqliteTable(
  'videos',
  {
    video_id: text('video_id').primaryKey(),
    brand_id: integer('brand_id')
      .notNull()
      .references(() => brands.id, { onDelete: 'cascade' }),
    platform: text('platform').notNull().default('tiktok'),
    content_type: text('content_type').notNull().default('video'),
    caption: text('caption'),
    video_url: text('video_url').notNull(),
    cover_url: text('cover_url'),
    duration_sec: integer('duration_sec').notNull().default(0),
    music_name: text('music_name'),
    music_author: text('music_author'),
    hashtags_json: text('hashtags_json'),
    published_at: text('published_at').notNull(),
    latest_views: integer('latest_views').notNull().default(0),
    latest_likes: integer('latest_likes').notNull().default(0),
    latest_comments: integer('latest_comments').notNull().default(0),
    latest_shares: integer('latest_shares').notNull().default(0),
    latest_saves: integer('latest_saves').notNull().default(0),
    latest_er: real('latest_er').notNull().default(0),
    latest_er_by_followers: real('latest_er_by_followers').notNull().default(0),
    latest_save_rate: real('latest_save_rate').notNull().default(0),
    latest_share_rate: real('latest_share_rate').notNull().default(0),
    prev_views: integer('prev_views'),
    views_delta: integer('views_delta'),
    last_synced_at: text('last_synced_at').notNull(),
    is_ad: integer('is_ad').notNull().default(0),
    ad_source: text('ad_source'),
    ad_status: text('ad_status'),
    ad_detected_at: text('ad_detected_at'),
  },
  (table) => [
    index('idx_videos_brand_pub').on(table.brand_id, table.published_at),
    index('idx_videos_pub').on(table.published_at),
    index('idx_videos_er').on(table.latest_er),
    index('idx_videos_platform_pub').on(table.platform, table.published_at),
    index('idx_videos_is_ad').on(table.is_ad),
  ],
);

export const videoSnapshots = sqliteTable(
  'video_snapshots',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    video_id: text('video_id')
      .notNull()
      .references(() => videos.video_id, { onDelete: 'cascade' }),
    brand_id: integer('brand_id')
      .notNull()
      .references(() => brands.id, { onDelete: 'cascade' }),
    platform: text('platform').notNull().default('tiktok'),
    sync_log_id: integer('sync_log_id')
      .notNull()
      .references(() => syncLogs.id, { onDelete: 'cascade' }),
    views: integer('views').notNull().default(0),
    likes: integer('likes').notNull().default(0),
    comments: integer('comments').notNull().default(0),
    shares: integer('shares').notNull().default(0),
    saves: integer('saves').notNull().default(0),
    er: real('er').notNull().default(0),
    synced_at: text('synced_at').notNull(),
  },
  (table) => [
    index('idx_video_snapshots_vid_date').on(table.video_id, table.synced_at),
  ],
);
