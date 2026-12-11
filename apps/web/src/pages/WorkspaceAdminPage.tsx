import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Database,
  Edit3,
  Gauge,
  Megaphone,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import type {
  BrandWithStats,
  PlatformFilter,
  SyncStatus,
} from '@tiktok-workspace/shared';
import { BrandAvatar } from '@/components/BrandAvatar';
import { PlatformBadge } from '@/components/PlatformBadge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { EmptyState, Skeleton } from '@/components/ui/empty-state';
import {
  useBrands,
  useCreateBrand,
  useDeleteBrand,
  useSeedMockData,
  useSyncLogs,
  useSyncQuota,
  useSyncMetaAdLabels,
  useSyncTikTokAdLabels,
  useTriggerApifySync,
  useUpdateBrand,
} from '@/hooks/useApiQueries';
import {
  formatCompactNumber,
  formatCurrencyUsd,
  formatDateTime,
  formatRelativeTime,
} from '@/lib/formatters';
import { cn } from '@/lib/utils';

interface BrandFormState {
  id?: number;
  brand_name: string;
  tiktok_username: string;
  tiktok_advertiser_ids: string;
  instagram_username: string;
  instagram_enabled: boolean;
  meta_ad_account_ids: string;
  sync_interval_days: number;
  videos_per_sync: number;
  is_active: boolean;
}

const DEFAULT_FORM: BrandFormState = {
  brand_name: '',
  tiktok_username: '',
  tiktok_advertiser_ids: '',
  instagram_username: '',
  instagram_enabled: false,
  meta_ad_account_ids: '',
  sync_interval_days: 5,
  videos_per_sync: 12,
  is_active: true,
};

function SyncStatusBadge({ status }: { status: SyncStatus }) {
  switch (status) {
    case 'success':
      return (
        <Badge variant="success">
          <CheckCircle2 className="h-3 w-3" />
          Success
        </Badge>
      );
    case 'running':
      return (
        <Badge variant="info">
          <RefreshCw className="h-3 w-3 animate-spin" />
          Running
        </Badge>
      );
    case 'failed':
      return (
        <Badge variant="danger">
          <AlertCircle className="h-3 w-3" />
          Failed
        </Badge>
      );
    default:
      return <Badge variant="warning">Pending</Badge>;
  }
}

export function WorkspaceAdminPage({
  onNotify,
}: {
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}) {
  const { data: brands = [], isLoading: loadingBrands } = useBrands();
  const { data: quota, isLoading: loadingQuota } = useSyncQuota();
  const { data: logs = [], isLoading: loadingLogs } = useSyncLogs();

  const createMutation = useCreateBrand();
  const updateMutation = useUpdateBrand();
  const deleteMutation = useDeleteBrand();
  const triggerSyncMutation = useTriggerApifySync();
  const seedMutation = useSeedMockData();
  const metaAdsMutation = useSyncMetaAdLabels();
  const tiktokAdsMutation = useSyncTikTokAdLabels();

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<BrandFormState>(DEFAULT_FORM);
  const [syncConfirmPlatform, setSyncConfirmPlatform] =
    useState<PlatformFilter | null>(null);

  const openCreateModal = () => {
    setForm(DEFAULT_FORM);
    setModalOpen(true);
  };

  const openEditModal = (b: BrandWithStats) => {
    setForm({
      id: b.id,
      brand_name: b.brand_name,
      tiktok_username: b.tiktok_username,
      tiktok_advertiser_ids: b.tiktok_advertiser_ids ?? '',
      instagram_username: b.instagram_username ?? '',
      instagram_enabled: b.instagram_enabled === 1,
      meta_ad_account_ids: b.meta_ad_account_ids ?? '',
      sync_interval_days: b.sync_interval_days,
      videos_per_sync: b.videos_per_sync,
      is_active: b.is_active === 1,
    });
    setModalOpen(true);
  };

  const handleSaveBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedIg = form.instagram_username.trim().replace(/^@+/, '');
    try {
      const payload = {
        brand_name: form.brand_name,
        tiktok_username: form.tiktok_username,
        tiktok_advertiser_ids: form.tiktok_advertiser_ids.trim() || null,
        instagram_username: cleanedIg || null,
        instagram_enabled: Boolean(cleanedIg) && form.instagram_enabled,
        meta_ad_account_ids: form.meta_ad_account_ids.trim() || null,
        sync_interval_days: form.sync_interval_days,
        videos_per_sync: form.videos_per_sync,
        is_active: form.is_active,
      };
      if (form.id) {
        await updateMutation.mutateAsync({ id: form.id, input: payload });
        onNotify(`Updated ${form.brand_name}`, 'success');
      } else {
        await createMutation.mutateAsync(payload);
        onNotify(`Added brand ${form.brand_name}`, 'success');
      }
      setModalOpen(false);
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Failed to save brand',
        'error',
      );
    }
  };

  const handleToggleActive = async (b: BrandWithStats) => {
    try {
      await updateMutation.mutateAsync({
        id: b.id,
        input: { is_active: b.is_active !== 1 },
      });
      onNotify(
        `${b.brand_name} ${b.is_active === 1 ? 'paused' : 'activated'}`,
        'success',
      );
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Failed to update status',
        'error',
      );
    }
  };

  const handleDeleteBrand = async (b: BrandWithStats) => {
    if (
      !window.confirm(
        `Delete "${b.brand_name}" (@${b.tiktok_username}) and all its TikTok & Instagram snapshots?`,
      )
    ) {
      return;
    }
    try {
      await deleteMutation.mutateAsync(b.id);
      onNotify(`Deleted ${b.brand_name}`, 'success');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Failed to delete brand',
        'error',
      );
    }
  };

  const handleConfirmSyncNow = async () => {
    const platform = syncConfirmPlatform ?? 'all';
    setSyncConfirmPlatform(null);
    try {
      const res = await triggerSyncMutation.mutateAsync({ platform });
      if (res.triggered) {
        onNotify(
          `${res.message ?? 'Apify async run started'}. Data will arrive automatically via webhook.`,
          'success',
        );
      } else {
        onNotify(res.message || 'No active brands matched this platform', 'error');
      }
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Apify sync trigger failed',
        'error',
      );
    }
  };

  const handleSeedMock = async (platform: PlatformFilter) => {
    try {
      const res = await seedMutation.mutateAsync(platform);
      const label =
        platform === 'all'
          ? 'TikTok + Instagram'
          : platform === 'instagram'
            ? 'Instagram'
            : 'TikTok';
      onNotify(
        `Seeded ${label} mock data (${res.brandsSeeded} brands, ${res.periodsCreated} snapshot runs)!`,
        'success',
      );
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Failed to seed mock data',
        'error',
      );
    }
  };

  const handleSyncMetaAds = async () => {
    try {
      const res = await metaAdsMutation.mutateAsync(undefined);
      onNotify(
        `Meta Ads UEP mirrored: ${res.videosMatched} posts tagged ADS across ${res.accountsScanned} ad accounts (${res.adsScanned} ads scanned).`,
        'success',
      );
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Failed to sync Meta Ads labels',
        'error',
      );
    }
  };

  const handleSyncTikTokAds = async () => {
    try {
      const res = await tiktokAdsMutation.mutateAsync(undefined);
      onNotify(
        `TikTok Spark Ads mirrored: ${res.videosMatched} videos tagged ADS across ${res.advertisersScanned} advertisers (${res.adsScanned} ads scanned).`,
        'success',
      );
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Failed to sync TikTok Ads labels',
        'error',
      );
    }
  };

  const quotaPct = Math.min(100, quota?.usage_pct ?? 0);
  const tkNextCost =
    quota && quota.estimated_items_per_sync > 0
      ? (quota.estimated_items_per_sync / 1000) * quota.cost_per_1k_usd
      : 0;
  const igNextCost =
    quota && quota.instagram_enabled_brands_count > 0
      ? (quota.instagram_enabled_brands_count / 1000) * quota.ig_cost_per_1k_usd +
        0.001 +
        ((quota.instagram_enabled_brands_count * 12) / 1000) *
          quota.ig_cost_per_1k_usd
      : 0;

  const confirmEstimatedCost =
    syncConfirmPlatform === 'tiktok'
      ? tkNextCost
      : syncConfirmPlatform === 'instagram'
        ? igNextCost
        : tkNextCost + igNextCost;

  return (
    <div className="space-y-6">
      {/* Row 1: Quota Meter + Multi-Platform Sync Controls */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Gauge className="h-4 w-4 text-blue-600" />
                Apify Free-Tier Quota Meter
              </CardTitle>
              <CardDescription>
                Calendar month {quota?.month ?? '—'} combined spend vs $5.00 credit
              </CardDescription>
            </div>
            <Badge
              variant={
                quotaPct >= 85 ? 'danger' : quotaPct >= 60 ? 'warning' : 'success'
              }
            >
              {quotaPct.toFixed(1)}% Used
            </Badge>
          </CardHeader>
          <CardContent className="space-y-4">
            {loadingQuota ? (
              <Skeleton className="h-24 w-full" />
            ) : (
              <>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <span className="text-2xl font-bold text-slate-900">
                      {formatCurrencyUsd(quota?.totalCostUsd ?? 0)}
                    </span>
                    <span className="ml-1.5 text-sm text-slate-500">
                      / {formatCurrencyUsd(quota?.limitUsd ?? 5)}
                    </span>
                  </div>
                  <div className="text-xs text-slate-600">
                    TikTok:{' '}
                    <strong>
                      {formatCurrencyUsd(quota?.byPlatform?.tiktok?.costUsd ?? 0)}
                    </strong>{' '}
                    ({formatCompactNumber(quota?.byPlatform?.tiktok?.items ?? 0)} items)
                    {' · '}
                    Instagram:{' '}
                    <strong className="text-pink-700">
                      ${(quota?.byPlatform?.instagram?.costUsd ?? 0).toFixed(3)}
                    </strong>{' '}
                    ({formatCompactNumber(quota?.byPlatform?.instagram?.items ?? 0)} posts)
                  </div>
                </div>

                <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={cn(
                      'h-full rounded-full transition-all',
                      quotaPct >= 85
                        ? 'bg-rose-500'
                        : quotaPct >= 60
                          ? 'bg-amber-500'
                          : 'bg-blue-600',
                    )}
                    style={{ width: `${Math.max(quotaPct, 2)}%` }}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-slate-400" />
                    Next auto-sync:{' '}
                    <strong className="text-slate-700">
                      {quota?.next_auto_sync_at
                        ? `${formatRelativeTime(quota.next_auto_sync_at)} (${formatDateTime(quota.next_auto_sync_at)})`
                        : 'No active brands'}
                    </strong>
                  </span>
                  <span>
                    Rates: TT ${quota?.cost_per_1k_usd ?? 3}/1K · IG $
                    {quota?.ig_cost_per_1k_usd ?? 2.6}/1K profiles
                  </span>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Database className="h-4 w-4 text-violet-600" />
              Sync &amp; Testing Controls
            </CardTitle>
            <CardDescription>
              Run independent Apify jobs for TikTok, Instagram, or both
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            <Button
              variant="primary"
              className="w-full"
              disabled={
                triggerSyncMutation.isPending ||
                (quota?.active_brands_count ?? 0) === 0
              }
              onClick={() => setSyncConfirmPlatform('all')}
            >
              <RefreshCw
                className={cn(
                  'h-4 w-4',
                  triggerSyncMutation.isPending && 'animate-spin',
                )}
              />
              Sync All Platforms ({quota?.active_brands_count ?? 0} TT ·{' '}
              {quota?.instagram_enabled_brands_count ?? 0} IG)
            </Button>

            <div className="grid grid-cols-2 gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={
                  triggerSyncMutation.isPending ||
                  (quota?.active_brands_count ?? 0) === 0
                }
                onClick={() => setSyncConfirmPlatform('tiktok')}
              >
                Sync TikTok Only
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="border-pink-200 text-pink-700 hover:bg-pink-50"
                disabled={
                  triggerSyncMutation.isPending ||
                  (quota?.instagram_enabled_brands_count ?? 0) === 0
                }
                onClick={() => setSyncConfirmPlatform('instagram')}
              >
                Sync Instagram Only
              </Button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Button
                variant="outline"
                size="sm"
                className="border-amber-300 bg-amber-50/70 text-amber-900 hover:bg-amber-100/80"
                disabled={tiktokAdsMutation.isPending}
                onClick={handleSyncTikTokAds}
              >
                <Megaphone
                  className={cn(
                    'h-3.5 w-3.5 text-amber-600',
                    tiktokAdsMutation.isPending && 'animate-pulse',
                  )}
                />
                {tiktokAdsMutation.isPending
                  ? 'Mirroring TT Ads...'
                  : 'Sync TikTok Ads (Free)'}
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="border-amber-300 bg-amber-50/70 text-amber-900 hover:bg-amber-100/80"
                disabled={metaAdsMutation.isPending}
                onClick={handleSyncMetaAds}
              >
                <Megaphone
                  className={cn(
                    'h-3.5 w-3.5 text-amber-600',
                    metaAdsMutation.isPending && 'animate-pulse',
                  )}
                />
                {metaAdsMutation.isPending
                  ? 'Mirroring Meta...'
                  : 'Sync Meta Ads (Free)'}
              </Button>
            </div>

            <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-2.5">
              <Button
                variant="secondary"
                size="sm"
                disabled={seedMutation.isPending}
                onClick={() => handleSeedMock('all')}
              >
                <Database className="h-3.5 w-3.5" />
                Seed Mock (All)
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={seedMutation.isPending}
                onClick={() => handleSeedMock('instagram')}
              >
                <Database className="h-3.5 w-3.5 text-pink-600" />
                Seed Mock (IG)
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Row 2: Brand Manager Table */}
      <Card className="overflow-hidden">
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle>Managed Multi-Platform Brands ({brands.length})</CardTitle>
            <CardDescription>
              Configure TikTok &amp; Instagram handles per brand (12 latest posts, 5-day cycle)
            </CardDescription>
          </div>
          <Button variant="default" size="sm" onClick={openCreateModal}>
            <Plus className="h-4 w-4" />
            Add Brand
          </Button>
        </CardHeader>

        {loadingBrands ? (
          <div className="space-y-2 p-5">
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        ) : brands.length === 0 ? (
          <div className="p-5">
            <EmptyState
              title="No brands registered yet"
              description="Click Add Brand to start tracking TikTok & Instagram profiles, or click Seed Mock above."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="border-y border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3">Brand</th>
                  <th className="px-4 py-3">TikTok</th>
                  <th className="px-4 py-3">Instagram</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Schedule</th>
                  <th className="px-4 py-3">Last Synced</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {brands.map((brand) => (
                  <tr key={brand.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-3">
                        <BrandAvatar
                          name={brand.brand_name}
                          avatarUrl={brand.avatar_url ?? brand.instagram_avatar_url}
                          size="sm"
                        />
                        <div className="font-semibold text-slate-900">
                          {brand.brand_name}
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-xs font-medium text-slate-800">
                        @{brand.tiktok_username}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {brand.latest_followers > 0
                          ? `${formatCompactNumber(brand.latest_followers)} followers`
                          : 'Not synced'}
                        {brand.tiktok_advertiser_ids && (
                          <span className="ml-1.5 text-amber-700">
                            · {brand.tiktok_advertiser_ids.split(',').length} TT Adv
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {brand.instagram_username ? (
                        <div>
                          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-800">
                            <span>@{brand.instagram_username}</span>
                            {brand.instagram_enabled === 1 ? (
                              <Badge variant="purple" className="px-1.5 py-0 text-[10px]">
                                On
                              </Badge>
                            ) : (
                              <Badge variant="default" className="px-1.5 py-0 text-[10px]">
                                Off
                              </Badge>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {brand.latest_ig_followers > 0
                              ? `${formatCompactNumber(brand.latest_ig_followers)} followers`
                              : 'Not synced'}
                            {brand.meta_ad_account_ids && (
                              <span className="ml-1.5 text-amber-700">
                                · {brand.meta_ad_account_ids.split(',').length} Meta Ad Acct
                              </span>
                            )}
                          </div>
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">Not linked</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {brand.is_active === 1 ? (
                        <Badge variant="success">Active</Badge>
                      ) : (
                        <Badge variant="default">Paused</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      Every <strong>{brand.sync_interval_days}d</strong> ·{' '}
                      <strong>{brand.videos_per_sync}</strong> posts
                    </td>
                    <td className="px-4 py-3 text-[11px] text-slate-600">
                      <div>
                        TT:{' '}
                        {brand.last_synced_at
                          ? formatDateTime(brand.last_synced_at)
                          : 'Never'}
                      </div>
                      {brand.instagram_username && (
                        <div className="text-pink-700">
                          IG:{' '}
                          {brand.instagram_last_synced_at
                            ? formatDateTime(brand.instagram_last_synced_at)
                            : 'Never'}
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleToggleActive(brand)}
                          title={brand.is_active === 1 ? 'Pause brand' : 'Activate brand'}
                        >
                          {brand.is_active === 1 ? (
                            <Pause className="h-4 w-4" />
                          ) : (
                            <Play className="h-4 w-4 text-emerald-600" />
                          )}
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => openEditModal(brand)}
                          title="Edit brand & Instagram settings"
                        >
                          <Edit3 className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleDeleteBrand(brand)}
                          title="Delete brand"
                          className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Row 3: Sync Logs Table */}
      <Card className="overflow-hidden">
        <CardHeader>
          <CardTitle>Recent Sync Logs (Latest 50)</CardTitle>
          <CardDescription>
            Audit trail of TikTok &amp; Instagram sync runs
          </CardDescription>
        </CardHeader>
        {loadingLogs ? (
          <div className="space-y-2 p-5">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : logs.length === 0 ? (
          <div className="px-5 pb-6 text-sm text-slate-400">
            No sync runs recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="border-y border-slate-200 bg-slate-50 font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-2.5">ID</th>
                  <th className="px-4 py-2.5">Platform</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Provider / Trigger</th>
                  <th className="px-4 py-2.5">Brands</th>
                  <th className="px-4 py-2.5">Items</th>
                  <th className="px-4 py-2.5">Est. Cost</th>
                  <th className="px-4 py-2.5">Started</th>
                  <th className="px-5 py-2.5">Notes / Error</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-2.5 font-mono text-slate-500">
                      #{log.id}
                    </td>
                    <td className="px-4 py-2.5">
                      <PlatformBadge
                        platform={
                          log.platform === 'instagram' ? 'instagram' : 'tiktok'
                        }
                      />
                    </td>
                    <td className="px-4 py-2.5">
                      <SyncStatusBadge status={log.status} />
                    </td>
                    <td className="px-4 py-2.5">
                      <span className="font-medium uppercase text-slate-700">
                        {log.provider}
                      </span>{' '}
                      <span className="text-slate-400">({log.trigger_type})</span>
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">
                      {log.brands_targeted}
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-slate-800">
                      {log.items_fetched}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">
                      ${log.estimated_cost_usd.toFixed(4)}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap text-slate-600">
                      {formatDateTime(log.started_at)}
                    </td>
                    <td className="max-w-xs truncate px-5 py-2.5 text-rose-600">
                      {log.error_message ||
                        (log.apify_run_id ? (
                          <span className="font-mono text-slate-400">
                            run:{log.apify_run_id}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Add/Edit Brand Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-slate-900">
                {form.id ? 'Edit Brand' : 'Add Brand'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveBrand} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  Brand Name
                </label>
                <input
                  type="text"
                  required
                  value={form.brand_name}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, brand_name: e.target.value }))
                  }
                  placeholder="e.g. Kopi Nusantara"
                  className="h-9 w-full rounded-lg border border-slate-200 px-3 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  TikTok Username (without @)
                </label>
                <input
                  type="text"
                  required
                  value={form.tiktok_username}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      tiktok_username: e.target.value.replace(/^@+/, ''),
                    }))
                  }
                  placeholder="e.g. kopinusantara.id"
                  className="h-9 w-full rounded-lg border border-slate-200 px-3 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-amber-900">
                  TikTok Advertiser IDs for Spark Ads Label (comma-separated, optional)
                </label>
                <input
                  type="text"
                  value={form.tiktok_advertiser_ids}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      tiktok_advertiser_ids: e.target.value,
                    }))
                  }
                  placeholder="e.g. 7000000000000000001, 7000000000000000002"
                  className="h-9 w-full rounded-lg border border-amber-200 bg-amber-50/30 px-3 text-xs font-mono focus:border-amber-500 focus:outline-none"
                />
              </div>

              <div className="rounded-xl border border-pink-100 bg-pink-50/40 p-3.5 space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-pink-900">
                    Instagram Username (optional, without @)
                  </label>
                  <input
                    type="text"
                    value={form.instagram_username}
                    onChange={(e) => {
                      const val = e.target.value.replace(/^@+/, '');
                      setForm((f) => ({
                        ...f,
                        instagram_username: val,
                        instagram_enabled: val.trim() ? true : false,
                      }));
                    }}
                    placeholder="e.g. kopinusantara.official"
                    className="h-9 w-full rounded-lg border border-pink-200 bg-white px-3 text-sm focus:border-pink-500 focus:outline-none"
                  />
                </div>

                <label className="flex items-center gap-2 text-xs font-medium text-pink-900">
                  <input
                    type="checkbox"
                    disabled={!form.instagram_username.trim()}
                    checked={
                      Boolean(form.instagram_username.trim()) &&
                      form.instagram_enabled
                    }
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        instagram_enabled: e.target.checked,
                      }))
                    }
                    className="h-4 w-4 rounded border-pink-300 text-pink-600"
                  />
                  Enable Instagram Sync (12 latest posts every cycle)
                </label>

                <div>
                  <label className="mb-1 block text-xs font-medium text-amber-900">
                    Meta Ad Account IDs for UEP Ads Label (comma-separated, optional)
                  </label>
                  <input
                    type="text"
                    value={form.meta_ad_account_ids}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        meta_ad_account_ids: e.target.value,
                      }))
                    }
                    placeholder="e.g. act_1000000000000001, act_1000000000000002"
                    className="h-9 w-full rounded-lg border border-amber-200 bg-white px-3 text-xs font-mono focus:border-amber-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    Sync Interval (Days)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    required
                    value={form.sync_interval_days}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        sync_interval_days: Number(e.target.value) || 5,
                      }))
                    }
                    className="h-9 w-full rounded-lg border border-slate-200 px-3 text-sm focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700">
                    TikTok Videos / Sync
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    required
                    value={form.videos_per_sync}
                    onChange={(e) =>
                      setForm((f) => ({
                        ...f,
                        videos_per_sync: Number(e.target.value) || 12,
                      }))
                    }
                    className="h-9 w-full rounded-lg border border-slate-200 px-3 text-sm focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={form.is_active}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, is_active: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-slate-300 text-blue-600"
                />
                Include brand in scheduled &amp; manual syncs
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  disabled={createMutation.isPending || updateMutation.isPending}
                >
                  {form.id ? 'Save Changes' : 'Add Brand'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Sync Now Confirmation Modal */}
      {syncConfirmPlatform && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="text-lg font-semibold text-slate-900">
              Confirm Manual Apify Sync (
              {syncConfirmPlatform === 'all'
                ? 'TikTok + Instagram'
                : syncConfirmPlatform === 'instagram'
                  ? 'Instagram Only'
                  : 'TikTok Only'}
              )
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              Launches asynchronous Apify scraper run(s) and ingests results
              automatically via webhook.
            </p>
            <div className="mt-4 rounded-xl bg-slate-50 p-3.5 text-xs space-y-1.5 text-slate-700">
              {syncConfirmPlatform !== 'instagram' && (
                <div className="flex justify-between">
                  <span>TikTok ({quota?.active_brands_count ?? 0} brands):</span>
                  <strong>
                    ~{quota?.estimated_items_per_sync ?? 0} videos (~$
                    {tkNextCost.toFixed(3)})
                  </strong>
                </div>
              )}
              {syncConfirmPlatform !== 'tiktok' && (
                <div className="flex justify-between">
                  <span>
                    Instagram ({quota?.instagram_enabled_brands_count ?? 0}{' '}
                    profiles + Reels Views):
                  </span>
                  <strong>
                    ~{(quota?.instagram_enabled_brands_count ?? 0) * 12} posts + Reels (~$
                    {igNextCost.toFixed(3)})
                  </strong>
                </div>
              )}
              <div className="flex justify-between border-t border-slate-200 pt-1.5 font-semibold text-slate-900">
                <span>Total Estimated Apify Cost:</span>
                <span>~${confirmEstimatedCost.toFixed(4)}</span>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => setSyncConfirmPlatform(null)}
              >
                Cancel
              </Button>
              <Button variant="primary" onClick={handleConfirmSyncNow}>
                Start Async Sync
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
