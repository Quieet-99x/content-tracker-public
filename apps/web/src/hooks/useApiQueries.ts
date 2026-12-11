import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  CreateBrandInput,
  PlatformFilter,
  TopVideoMetric,
  UpdateBrandInput,
} from '@tiktok-workspace/shared';
import {
  createBrand,
  deleteBrand,
  fetchBrandCompare,
  fetchBrands,
  fetchOverview,
  fetchSyncLogs,
  fetchSyncQuota,
  fetchVideos,
  seedMockData,
  syncMetaAdLabels,
  syncTikTokAdLabels,
  toggleVideoAdLabel,
  triggerApifySync,
  updateBrand,
  type GlobalFilterQuery,
  type VideosTableQuery,
} from '../lib/api-client';

export function useBrands() {
  return useQuery({
    queryKey: ['brands'],
    queryFn: fetchBrands,
  });
}

export function useOverview(filters: GlobalFilterQuery, topBy: TopVideoMetric) {
  return useQuery({
    queryKey: ['overview', filters, topBy],
    queryFn: () => fetchOverview(filters, topBy),
  });
}

export function useVideos(filters: GlobalFilterQuery, table: VideosTableQuery) {
  return useQuery({
    queryKey: ['videos', filters, table],
    queryFn: () => fetchVideos(filters, table),
  });
}

export function useBrandCompare(filters: GlobalFilterQuery) {
  return useQuery({
    queryKey: ['brand-compare', filters],
    queryFn: () => fetchBrandCompare(filters),
  });
}

export function useSyncLogs() {
  return useQuery({
    queryKey: ['sync-logs'],
    queryFn: fetchSyncLogs,
    refetchInterval: (query) => {
      const hasRunning = query.state.data?.some((l) => l.status === 'running');
      return hasRunning ? 5000 : false;
    },
  });
}

export function useSyncQuota() {
  return useQuery({
    queryKey: ['sync-quota'],
    queryFn: fetchSyncQuota,
  });
}

export function useCreateBrand() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateBrandInput) => createBrand(input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['brands'] });
      qc.invalidateQueries({ queryKey: ['sync-quota'] });
    },
  });
}

export function useUpdateBrand() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: number; input: UpdateBrandInput }) =>
      updateBrand(id, input),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['brands'] });
      qc.invalidateQueries({ queryKey: ['sync-quota'] });
      qc.invalidateQueries({ queryKey: ['overview'] });
      qc.invalidateQueries({ queryKey: ['videos'] });
      qc.invalidateQueries({ queryKey: ['brand-compare'] });
    },
  });
}

export function useDeleteBrand() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => deleteBrand(id),
    onSuccess: () => {
      qc.invalidateQueries();
    },
  });
}

export function useTriggerApifySync() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      platform = 'all',
      brandIds,
    }: {
      platform?: PlatformFilter;
      brandIds?: number[];
    } = {}) => triggerApifySync(platform, brandIds),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['sync-logs'] });
      qc.invalidateQueries({ queryKey: ['sync-quota'] });
    },
  });
}

export function useSeedMockData() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (platform: PlatformFilter = 'all') => seedMockData(platform),
    onSuccess: () => {
      qc.invalidateQueries();
    },
  });
}

export function useSyncMetaAdLabels() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (brandIds?: number[]) => syncMetaAdLabels(brandIds),
    onSuccess: () => {
      qc.invalidateQueries();
    },
  });
}

export function useSyncTikTokAdLabels() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (brandIds?: number[]) => syncTikTokAdLabels(brandIds),
    onSuccess: () => {
      qc.invalidateQueries();
    },
  });
}

export function useToggleVideoAdLabel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ videoId, isAd }: { videoId: string; isAd: boolean }) =>
      toggleVideoAdLabel(videoId, isAd),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['videos'] });
      qc.invalidateQueries({ queryKey: ['overview'] });
      qc.invalidateQueries({ queryKey: ['brand-compare'] });
    },
  });
}
