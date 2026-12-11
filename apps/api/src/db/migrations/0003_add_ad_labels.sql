-- Phase 2.5: Additive-only Ads / UEP Content Labels (Non-Breaking)

ALTER TABLE brands ADD COLUMN meta_ad_account_ids TEXT;

ALTER TABLE videos ADD COLUMN is_ad INTEGER NOT NULL DEFAULT 0;
ALTER TABLE videos ADD COLUMN ad_source TEXT;
ALTER TABLE videos ADD COLUMN ad_status TEXT;
ALTER TABLE videos ADD COLUMN ad_detected_at TEXT;

CREATE INDEX IF NOT EXISTS idx_videos_is_ad ON videos(is_ad);
