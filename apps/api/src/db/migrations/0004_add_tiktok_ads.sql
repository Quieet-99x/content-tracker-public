-- Non-breaking additive migration for TikTok Spark Ads UEP mirroring
ALTER TABLE brands ADD COLUMN tiktok_advertiser_ids TEXT;
