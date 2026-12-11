import type { Env } from '../env';

interface MetaAdCreative {
  id?: string;
  body?: string;
  instagram_permalink_url?: string;
  effective_instagram_media_id?: string;
  source_instagram_media_id?: string;
}

interface MetaAdNode {
  id?: string;
  effective_status?: string;
  created_time?: string;
  creative?: MetaAdCreative;
}

interface MetaAdsPageResponse {
  data?: MetaAdNode[];
  paging?: {
    next?: string;
  };
  error?: {
    message?: string;
    code?: number;
  };
}

export interface DetectedUepPost {
  shortCode: string | null;
  captionKey: string | null;
  status: string; // 'ACTIVE' preferred if any ad is active, otherwise latest status
  adAccountId: string;
}

/**
 * Normalizes comma / whitespace / newline separated Meta Ad Account IDs into unique `act_<digits>` strings.
 */
export function parseMetaAdAccountIds(raw: string | null | undefined): string[] {
  if (!raw || !raw.trim()) return [];
  const tokens = raw
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const normalized = new Set<string>();
  for (const token of tokens) {
    const cleaned = token.replace(/^act_/i, '').replace(/[^\d]/g, '');
    if (cleaned.length >= 6) {
      normalized.add(`act_${cleaned}`);
    }
  }
  return Array.from(normalized);
}

export function normalizeMetaAdAccountIdsString(
  raw: string | null | undefined,
): string | null {
  const list = parseMetaAdAccountIds(raw);
  return list.length > 0 ? list.join(',') : null;
}

/**
 * Extracts Instagram shortCode from a permalink URL like:
 * https://www.instagram.com/p/Df8lai4s1Vt/ or https://www.instagram.com/reel/DgJaGNGBlYt/
 * Ignores dark-post obfuscated tokens (> 24 chars).
 */
export function extractShortCodeFromPermalink(url?: string): string | null {
  if (!url) return null;
  const match = url.match(/instagram\.com\/(?:p|reel|tv)\/([A-Za-z0-9_-]+)/i);
  const code = match?.[1];
  if (!code || code.length > 24) return null;
  return code;
}

/**
 * Creates a normalized caption signature (lowercase alphanumeric prefix, min 24 chars)
 * to reliably match Meta UEP ads whose ad-delivery permalink differs from the organic IG shortCode.
 */
export function normalizeCaptionKey(raw?: string | null): string | null {
  if (!raw) return null;
  const cleaned = raw
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  if (cleaned.length < 24) return null;
  return cleaned.slice(0, 96);
}

export class MetaAdsProvider {
  private readonly graphBase = 'https://graph.facebook.com/v21.0';

  /**
   * Read-only scan of a Meta Ad Account for UEP (Use Existing Post) Instagram ads.
   * Captures BOTH shortCode (from instagram_permalink_url) AND normalized caption key
   * (for ads with source_instagram_media_id, since Meta clones UEP ad permalinks).
   */
  async scanAdAccountForUep(
    adAccountId: string,
    env: Env,
    options: { maxPages?: number; lookbackDays?: number } = {},
  ): Promise<{
    adAccountId: string;
    adsScanned: number;
    byShortCode: Map<string, DetectedUepPost>;
    byCaptionKey: Map<string, DetectedUepPost>;
    error?: string;
  }> {
    if (!env.META_ACCESS_TOKEN) {
      throw new Error('META_ACCESS_TOKEN is not configured');
    }

    const maxPages = options.maxPages ?? 2;
    const lookbackDays = options.lookbackDays ?? 180;
    const cutoffMs = Date.now() - lookbackDays * 24 * 60 * 60 * 1000;

    const byShortCode = new Map<string, DetectedUepPost>();
    const byCaptionKey = new Map<string, DetectedUepPost>();
    let adsScanned = 0;

    let nextUrl: string | null =
      `${this.graphBase}/${encodeURIComponent(adAccountId)}/ads` +
      `?fields=${encodeURIComponent(
        'effective_status,created_time,creative{instagram_permalink_url,source_instagram_media_id,body}',
      )}` +
      `&effective_status=${encodeURIComponent(
        JSON.stringify(['ACTIVE', 'PAUSED', 'CAMPAIGN_PAUSED', 'ADSET_PAUSED']),
      )}` +
      `&limit=80` +
      `&access_token=${encodeURIComponent(env.META_ACCESS_TOKEN)}`;

    for (let page = 0; page < maxPages && nextUrl; page++) {
      let res: Response;
      try {
        res = await fetch(nextUrl, {
          method: 'GET',
          signal: AbortSignal.timeout(15_000),
        });
      } catch (err) {
        return {
          adAccountId,
          adsScanned,
          byShortCode,
          byCaptionKey,
          error:
            err instanceof Error
              ? `Fetch timeout/error: ${err.message}`
              : 'Fetch timeout/error',
        };
      }
      const json = (await res.json()) as MetaAdsPageResponse;

      if (!res.ok || json.error) {
        return {
          adAccountId,
          adsScanned,
          byShortCode,
          byCaptionKey,
          error: json.error?.message || `HTTP ${res.status}`,
        };
      }

      const nodes = Array.isArray(json.data) ? json.data : [];
      if (nodes.length === 0) break;

      let reachedCutoff = false;

      for (const ad of nodes) {
        adsScanned++;

        if (ad.created_time) {
          const createdMs = Date.parse(ad.created_time);
          if (!Number.isNaN(createdMs) && createdMs < cutoffMs) {
            reachedCutoff = true;
          }
        }

        const creative = ad.creative;
        if (!creative) continue;

        const status = ad.effective_status || 'UNKNOWN';
        const shortCode = extractShortCodeFromPermalink(
          creative.instagram_permalink_url,
        );
        // Only index captionKey for true UEP / Existing Post ads (source_instagram_media_id present)
        const captionKey = creative.source_instagram_media_id
          ? normalizeCaptionKey(creative.body)
          : null;

        if (shortCode) {
          const prev = byShortCode.get(shortCode);
          if (!prev || status === 'ACTIVE') {
            byShortCode.set(shortCode, {
              shortCode,
              captionKey,
              status,
              adAccountId,
            });
          }
        }

        if (captionKey) {
          const prev = byCaptionKey.get(captionKey);
          if (!prev || status === 'ACTIVE') {
            byCaptionKey.set(captionKey, {
              shortCode,
              captionKey,
              status,
              adAccountId,
            });
          }
        }
      }

      if (reachedCutoff) break;
      nextUrl = json.paging?.next ?? null;
    }

    return {
      adAccountId,
      adsScanned,
      byShortCode,
      byCaptionKey,
    };
  }
}
