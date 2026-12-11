-- Phase 2: Additive-only Instagram multi-brand integration (Non-Breaking)

-- 1. Add Instagram configuration columns to brands
ALTER TABLE brands ADD COLUMN instagram_username TEXT;
ALTER TABLE brands ADD COLUMN instagram_avatar_url TEXT;
ALTER TABLE brands ADD COLUMN instagram_enabled INTEGER NOT NULL DEFAULT 0;
ALTER TABLE brands ADD COLUMN instagram_last_synced_at TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_brands_ig_username
  ON brands(instagram_username)
  WHERE instagram_username IS NOT NULL;

-- 2. Add platform discriminator to sync_logs
ALTER TABLE sync_logs ADD COLUMN platform TEXT NOT NULL DEFAULT 'tiktok';

-- 3. Add platform discriminator to profile_snapshots
ALTER TABLE profile_snapshots ADD COLUMN platform TEXT NOT NULL DEFAULT 'tiktok';
CREATE INDEX IF NOT EXISTS idx_profile_snapshots_brand_plat_date
  ON profile_snapshots(brand_id, platform, synced_at);

-- 4. Add platform, content_type, & ER by followers to unified videos table
ALTER TABLE videos ADD COLUMN platform TEXT NOT NULL DEFAULT 'tiktok';
ALTER TABLE videos ADD COLUMN content_type TEXT NOT NULL DEFAULT 'video';
ALTER TABLE videos ADD COLUMN latest_er_by_followers REAL NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS idx_videos_platform_pub ON videos(platform, published_at);

-- 5. Add platform discriminator to video_snapshots
ALTER TABLE video_snapshots ADD COLUMN platform TEXT NOT NULL DEFAULT 'tiktok';
