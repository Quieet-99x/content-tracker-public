import type {
  AdFilter,
  Brand,
  BrandCompareResponse,
  BrandWithStats,
  ContentTypeFilter,
  CreateBrandInput,
  DurationBucket,
  OverviewResponse,
  PerformanceTier,
  PlatformFilter,
  SyncLog,
  SyncQuota,
  TopVideoMetric,
  UpdateBrandInput,
  VideoSortField,
  VideosQueryResponse,
} from '@tiktok-workspace/shared';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

export interface GlobalFilterQuery {
  brandIds: number[];
  platform: PlatformFilter;
  adFilter: AdFilter;
  from: string;
  to: string;
}

export interface VideosTableQuery {
  contentType: ContentTypeFilter;
  sortBy: VideoSortField;
  order: 'asc' | 'desc';
  duration: 'all' | DurationBucket;
  tier: 'all' | PerformanceTier;
  search: string;
  page: number;
  limit: number;
}

function buildSearchParams(
  params: Record<string, string | number | undefined>,
): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') {
      sp.set(k, String(v));
    }
  }
  const str = sp.toString();
  return str ? `?${str}` : '';
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const apiKey = import.meta.env.VITE_ADMIN_API_KEY;
  if (apiKey) {
    headers['X-API-Key'] = apiKey;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      ...headers,
      ...(init?.headers ?? {}),
    },
  });

  if (!res.ok) {
    let errMsg = `Request failed (${res.status})`;
    try {
      const body = (await res.json()) as { error?: string };
      if (body?.error) errMsg = body.error;
    } catch {
      // keep status message
    }
    throw new Error(errMsg);
  }

  return (await res.json()) as T;
}

export async function fetchBrands(): Promise<BrandWithStats[]> {
  const res = await apiFetch<{ brands: BrandWithStats[] }>('/api/brands');
  return res.brands;
}

export async function createBrand(input: CreateBrandInput): Promise<Brand> {
  const res = await apiFetch<{ brand: Brand }>('/api/brands', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  return res.brand;
}

export async function updateBrand(
  id: number,
  input: UpdateBrandInput,
): Promise<Brand> {
  const res = await apiFetch<{ brand: Brand }>(`/api/brands/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
  return res.brand;
}

export async function deleteBrand(id: number): Promise<void> {
  await apiFetch<{ deleted: boolean }>(`/api/brands/${id}`, {
    method: 'DELETE',
  });
}

export async function triggerApifySync(
  platform: PlatformFilter = 'all',
  brandIds?: number[],
) {
  return apiFetch<{
    triggered: boolean;
    message?: string;
    syncLogId: number | null;
    apifyRunId?: string;
    brandsTargeted: number;
    estimatedItems?: number;
    runs?: Array<{
      platform: string;
      triggered: boolean;
      apifyRunId?: string;
      brandsTargeted: number;
    }>;
  }>('/api/sync/trigger', {
    method: 'POST',
    body: JSON.stringify({
      platform,
      ...(brandIds && brandIds.length > 0 ? { brandIds } : {}),
    }),
  });
}

export async function seedMockData(platform: PlatformFilter = 'all') {
  return apiFetch<{
    ok: boolean;
    platform: PlatformFilter;
    brandsSeeded: number;
    periodsCreated: number;
  }>('/api/sync/mock', {
    method: 'POST',
    body: JSON.stringify({ platform }),
  });
}

export async function syncMetaAdLabels(brandIds?: number[]) {
  return apiFetch<{
    ok: boolean;
    accountsScanned: number;
    adsScanned: number;
    uepShortCodesFound: number;
    videosMatched: number;
    errors?: string[];
    message?: string;
  }>('/api/sync/meta-ads', {
    method: 'POST',
    body: JSON.stringify(brandIds && brandIds.length > 0 ? { brandIds } : {}),
  });
}

export async function syncTikTokAdLabels(brandIds?: number[]) {
  return apiFetch<{
    ok: boolean;
    advertisersScanned: number;
    adsScanned: number;
    authorizedScanned: number;
    sparkItemsFound: number;
    videosMatched: number;
    errors?: string[];
    message?: string;
  }>('/api/sync/tiktok-ads', {
    method: 'POST',
    body: JSON.stringify(brandIds && brandIds.length > 0 ? { brandIds } : {}),
  });
}

export async function toggleVideoAdLabel(videoId: string, isAd: boolean) {
  return apiFetch<{ ok: boolean; video_id: string; is_ad: boolean }>(
    `/api/analytics/videos/${encodeURIComponent(videoId)}/ad-label`,
    {
      method: 'PATCH',
      body: JSON.stringify({ is_ad: isAd }),
    },
  );
}

export async function fetchSyncLogs(): Promise<SyncLog[]> {
  const res = await apiFetch<{ logs: SyncLog[] }>('/api/sync/logs');
  return res.logs;
}

export async function fetchSyncQuota(): Promise<SyncQuota> {
  return apiFetch<SyncQuota>('/api/sync/quota');
}

export async function fetchOverview(
  filters: GlobalFilterQuery,
  topBy: TopVideoMetric,
): Promise<OverviewResponse> {
  const qs = buildSearchParams({
    brandIds:
      filters.brandIds.length > 0 ? filters.brandIds.join(',') : undefined,
    platform: filters.platform,
    adFilter: filters.adFilter !== 'all' ? filters.adFilter : undefined,
    from: filters.from,
    to: filters.to,
    topBy,
  });
  return apiFetch<OverviewResponse>(`/api/analytics/overview${qs}`);
}

export async function fetchVideos(
  filters: GlobalFilterQuery,
  table: VideosTableQuery,
): Promise<VideosQueryResponse> {
  const qs = buildSearchParams({
    brandIds:
      filters.brandIds.length > 0 ? filters.brandIds.join(',') : undefined,
    platform: filters.platform,
    adFilter: filters.adFilter !== 'all' ? filters.adFilter : undefined,
    contentType: table.contentType,
    from: filters.from,
    to: filters.to,
    sortBy: table.sortBy,
    order: table.order,
    duration: table.duration,
    tier: table.tier,
    search: table.search.trim() || undefined,
    page: table.page,
    limit: table.limit,
  });
  return apiFetch<VideosQueryResponse>(`/api/analytics/videos${qs}`);
}

export function getVideosExportUrl(
  filters: GlobalFilterQuery,
  table: Omit<VideosTableQuery, 'page' | 'limit'>,
): string {
  const qs = buildSearchParams({
    brandIds:
      filters.brandIds.length > 0 ? filters.brandIds.join(',') : undefined,
    platform: filters.platform,
    adFilter: filters.adFilter !== 'all' ? filters.adFilter : undefined,
    contentType: table.contentType,
    from: filters.from,
    to: filters.to,
    sortBy: table.sortBy,
    order: table.order,
    duration: table.duration,
    tier: table.tier,
    search: table.search.trim() || undefined,
  });
  return `${API_BASE}/api/analytics/videos/export${qs}`;
}

export async function fetchBrandCompare(
  filters: GlobalFilterQuery,
): Promise<BrandCompareResponse> {
  const qs = buildSearchParams({
    brandIds:
      filters.brandIds.length > 0 ? filters.brandIds.join(',') : undefined,
    platform: filters.platform,
    adFilter: filters.adFilter !== 'all' ? filters.adFilter : undefined,
    from: filters.from,
    to: filters.to,
  });
  return apiFetch<BrandCompareResponse>(`/api/analytics/brands/compare${qs}`);
}
