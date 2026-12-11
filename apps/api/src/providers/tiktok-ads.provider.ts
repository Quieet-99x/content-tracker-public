import type { Env } from '../env';

interface TikTokAdItem {
  ad_id?: string;
  tiktok_item_id?: string | number | null;
  operation_status?: string;
  secondary_status?: string;
}

interface TikTokAdGetResponse {
  code?: number;
  message?: string;
  data?: {
    list?: TikTokAdItem[];
    page_info?: {
      page?: number;
      page_size?: number;
      total_number?: number;
      total_page?: number;
    };
  };
}

interface TikTokVideoAuthItem {
  item_id?: string | number;
  item_info?: {
    item_id?: string | number;
  };
}

interface TikTokVideoListResponse {
  code?: number;
  message?: string;
  data?: {
    list?: TikTokVideoAuthItem[];
    page_info?: {
      total_number?: number;
      total_page?: number;
    };
  };
}

export interface DetectedTikTokSparkPost {
  itemId: string;
  status: string; // 'ACTIVE' | 'PAUSED' | 'AUTHORIZED'
  advertiserId: string;
}

/**
 * Normalizes comma / pipe / whitespace / newline separated TikTok Advertiser IDs into unique numeric strings.
 */
export function parseTikTokAdvertiserIds(
  raw: string | null | undefined,
): string[] {
  if (!raw || !raw.trim()) return [];
  const tokens = raw
    .split(/[\s,;|]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const normalized = new Set<string>();
  for (const token of tokens) {
    const cleaned = token.replace(/[^\d]/g, '');
    if (cleaned.length >= 10) {
      normalized.add(cleaned);
    }
  }
  return Array.from(normalized);
}

export function normalizeTikTokAdvertiserIdsString(
  raw: string | null | undefined,
): string | null {
  const list = parseTikTokAdvertiserIds(raw);
  return list.length > 0 ? list.join(',') : null;
}

function mapTikTokStatus(operationStatus?: string): string {
  if (!operationStatus) return 'PAUSED';
  const upper = operationStatus.toUpperCase();
  if (upper === 'ENABLE' || upper === 'ACTIVE') return 'ACTIVE';
  return 'PAUSED';
}

export class TikTokAdsProvider {
  private readonly apiBase = 'https://business-api.tiktok.com/open_api/v1.3';

  /**
   * Read-only scan of a TikTok Advertiser account for Spark Ads / UEP posts.
   * Uses /ad/get/ (page_size=1000, exact tiktok_item_id) and optionally /tt_video/list/
   * for authorized Spark Ads videos.
   */
  async scanAdvertiserForSparkAds(
    advertiserId: string,
    env: Env,
    options: { maxAdPages?: number; includeAuthorizedVideos?: boolean } = {},
  ): Promise<{
    advertiserId: string;
    adsScanned: number;
    authorizedScanned: number;
    byItemId: Map<string, DetectedTikTokSparkPost>;
    error?: string;
  }> {
    if (!env.TIKTOK_ADS_ACCESS_TOKEN) {
      throw new Error('TIKTOK_ADS_ACCESS_TOKEN is not configured');
    }

    const maxAdPages = options.maxAdPages ?? 2;
    const includeAuthorized = options.includeAuthorizedVideos ?? true;
    const byItemId = new Map<string, DetectedTikTokSparkPost>();
    let adsScanned = 0;
    let authorizedScanned = 0;
    const errors: string[] = [];

    const fieldsParam = encodeURIComponent(
      JSON.stringify(['tiktok_item_id', 'operation_status']),
    );

    // 1. Scan /ad/get/ (up to 1000 ads per page)
    for (let page = 1; page <= maxAdPages; page++) {
      const url =
        `${this.apiBase}/ad/get/` +
        `?advertiser_id=${encodeURIComponent(advertiserId)}` +
        `&fields=${fieldsParam}` +
        `&page=${page}&page_size=1000`;

      let res: Response;
      try {
        res = await fetch(url, {
          method: 'GET',
          headers: { 'Access-Token': env.TIKTOK_ADS_ACCESS_TOKEN },
          signal: AbortSignal.timeout(15_000),
        });
      } catch (err) {
        errors.push(
          err instanceof Error
            ? `ad/get timeout/error: ${err.message}`
            : 'ad/get timeout/error',
        );
        break;
      }

      const json = (await res.json()) as TikTokAdGetResponse;
      if (!res.ok || json.code !== 0) {
        errors.push(json.message || `ad/get HTTP ${res.status}`);
        break;
      }

      const list = Array.isArray(json.data?.list) ? json.data.list : [];
      for (const ad of list) {
        adsScanned++;
        if (!ad.tiktok_item_id) continue;
        const itemId = String(ad.tiktok_item_id).trim();
        if (!itemId) continue;

        const status = mapTikTokStatus(ad.operation_status);
        const prev = byItemId.get(itemId);
        if (!prev || status === 'ACTIVE') {
          byItemId.set(itemId, { itemId, status, advertiserId });
        }
      }

      const totalPages = json.data?.page_info?.total_page ?? 1;
      if (page >= totalPages || list.length === 0) break;
    }

    // 2. Optionally scan /tt_video/list/ (Spark Ads authorized video library)
    if (includeAuthorized) {
      const url =
        `${this.apiBase}/tt_video/list/` +
        `?advertiser_id=${encodeURIComponent(advertiserId)}` +
        `&page=1&page_size=50`;

      try {
        const res = await fetch(url, {
          method: 'GET',
          headers: { 'Access-Token': env.TIKTOK_ADS_ACCESS_TOKEN },
          signal: AbortSignal.timeout(12_000),
        });
        const json = (await res.json()) as TikTokVideoListResponse;
        if (res.ok && json.code === 0) {
          const list = Array.isArray(json.data?.list) ? json.data.list : [];
          for (const v of list) {
            authorizedScanned++;
            const rawId = v.item_info?.item_id ?? v.item_id;
            if (!rawId) continue;
            const itemId = String(rawId).trim();
            if (!itemId) continue;
            if (!byItemId.has(itemId)) {
              byItemId.set(itemId, {
                itemId,
                status: 'AUTHORIZED',
                advertiserId,
              });
            }
          }
        }
      } catch {
        // Non-fatal fallback; /ad/get/ is the primary source
      }
    }

    return {
      advertiserId,
      adsScanned,
      authorizedScanned,
      byItemId,
      error: errors.length > 0 ? errors.join('; ') : undefined,
    };
  }
}
