export interface Env {
  DB: D1Database;
  ASSETS?: Fetcher;
  APIFY_API_TOKEN?: string;
  WEBHOOK_SECRET?: string;
  PUBLIC_API_BASE_URL?: string;
  APIFY_COST_PER_1K_USD?: string;
  APIFY_IG_COST_PER_1K_PROFILES_USD?: string;
  APIFY_IG_REEL_COST_PER_1K_USD?: string;
  META_ACCESS_TOKEN?: string;
  TIKTOK_ADS_ACCESS_TOKEN?: string;
  ADMIN_API_KEY?: string;
}
