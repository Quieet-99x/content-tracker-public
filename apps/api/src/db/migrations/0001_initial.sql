PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS brands (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  brand_name TEXT NOT NULL,
  tiktok_username TEXT NOT NULL UNIQUE,
  avatar_url TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  sync_interval_days INTEGER NOT NULL DEFAULT 5,
  videos_per_sync INTEGER NOT NULL DEFAULT 12,
  last_synced_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sync_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  provider TEXT NOT NULL DEFAULT 'apify',
  trigger_type TEXT NOT NULL,
  apify_run_id TEXT,
  status TEXT NOT NULL,
  brands_targeted INTEGER NOT NULL DEFAULT 0,
  items_fetched INTEGER NOT NULL DEFAULT 0,
  estimated_cost_usd REAL NOT NULL DEFAULT 0,
  error_message TEXT,
  started_at TEXT NOT NULL,
  finished_at TEXT
);

CREATE TABLE IF NOT EXISTS profile_snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  brand_id INTEGER NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  sync_log_id INTEGER NOT NULL REFERENCES sync_logs(id) ON DELETE CASCADE,
  followers INTEGER NOT NULL DEFAULT 0,
  following INTEGER NOT NULL DEFAULT 0,
  total_likes INTEGER NOT NULL DEFAULT 0,
  total_videos INTEGER NOT NULL DEFAULT 0,
  verified INTEGER NOT NULL DEFAULT 0,
  bio TEXT,
  synced_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_profile_snapshots_brand_date ON profile_snapshots(brand_id, synced_at);

CREATE TABLE IF NOT EXISTS videos (
  video_id TEXT PRIMARY KEY,
  brand_id INTEGER NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  caption TEXT,
  video_url TEXT NOT NULL,
  cover_url TEXT,
  duration_sec INTEGER NOT NULL DEFAULT 0,
  music_name TEXT,
  music_author TEXT,
  hashtags_json TEXT,
  published_at TEXT NOT NULL,
  latest_views INTEGER NOT NULL DEFAULT 0,
  latest_likes INTEGER NOT NULL DEFAULT 0,
  latest_comments INTEGER NOT NULL DEFAULT 0,
  latest_shares INTEGER NOT NULL DEFAULT 0,
  latest_saves INTEGER NOT NULL DEFAULT 0,
  latest_er REAL NOT NULL DEFAULT 0,
  latest_save_rate REAL NOT NULL DEFAULT 0,
  latest_share_rate REAL NOT NULL DEFAULT 0,
  prev_views INTEGER,
  views_delta INTEGER,
  last_synced_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_videos_brand_pub ON videos(brand_id, published_at);
CREATE INDEX IF NOT EXISTS idx_videos_pub ON videos(published_at);
CREATE INDEX IF NOT EXISTS idx_videos_er ON videos(latest_er DESC);

CREATE TABLE IF NOT EXISTS video_snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  video_id TEXT NOT NULL REFERENCES videos(video_id) ON DELETE CASCADE,
  brand_id INTEGER NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  sync_log_id INTEGER NOT NULL REFERENCES sync_logs(id) ON DELETE CASCADE,
  views INTEGER NOT NULL DEFAULT 0,
  likes INTEGER NOT NULL DEFAULT 0,
  comments INTEGER NOT NULL DEFAULT 0,
  shares INTEGER NOT NULL DEFAULT 0,
  saves INTEGER NOT NULL DEFAULT 0,
  er REAL NOT NULL DEFAULT 0,
  synced_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_video_snapshots_vid_date ON video_snapshots(video_id, synced_at);
