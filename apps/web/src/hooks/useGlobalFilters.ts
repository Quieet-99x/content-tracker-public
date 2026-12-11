import { useCallback, useEffect, useState } from 'react';
import type { AdFilter, PlatformFilter } from '@tiktok-workspace/shared';

export type WorkspaceTab = 'overview' | 'content' | 'compare' | 'admin' | 'help';
export type DatePreset = '5d' | '14d' | '30d' | 'this_month' | '90d' | 'custom';

export interface GlobalFilterState {
  tab: WorkspaceTab;
  brandIds: number[];
  platform: PlatformFilter;
  adFilter: AdFilter;
  preset: DatePreset;
  from: string;
  to: string;
}

function toIsoDate(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function getPresetDates(preset: Exclude<DatePreset, 'custom'>): {
  from: string;
  to: string;
} {
  const today = new Date();
  const to = toIsoDate(today);
  const start = new Date(today);

  switch (preset) {
    case '5d':
      start.setDate(start.getDate() - 5);
      break;
    case '14d':
      start.setDate(start.getDate() - 14);
      break;
    case '30d':
      start.setDate(start.getDate() - 30);
      break;
    case '90d':
      start.setDate(start.getDate() - 90);
      break;
    case 'this_month':
      start.setDate(1);
      break;
  }

  return { from: toIsoDate(start), to };
}

function parseStateFromUrl(): GlobalFilterState {
  const params = new URLSearchParams(window.location.search);
  const tabRaw = params.get('tab');
  const tab: WorkspaceTab =
    tabRaw === 'overview' ||
    tabRaw === 'content' ||
    tabRaw === 'compare' ||
    tabRaw === 'admin' ||
    tabRaw === 'help'
      ? tabRaw
      : 'overview';

  const brandIdsRaw = params.get('brandIds') || '';
  const brandIds = brandIdsRaw
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isInteger(n) && n > 0);

  const platformRaw = params.get('platform');
  const platform: PlatformFilter =
    platformRaw === 'tiktok' || platformRaw === 'instagram'
      ? platformRaw
      : 'all';

  const adFilterRaw = params.get('adFilter');
  const adFilter: AdFilter =
    adFilterRaw === 'organic' || adFilterRaw === 'ads' ? adFilterRaw : 'all';

  const presetRaw = params.get('preset') as DatePreset | null;
  const validPresets: DatePreset[] = [
    '5d',
    '14d',
    '30d',
    'this_month',
    '90d',
    'custom',
  ];
  const preset: DatePreset =
    presetRaw && validPresets.includes(presetRaw) ? presetRaw : '30d';

  const defaultRange = getPresetDates(preset === 'custom' ? '30d' : preset);
  const from = params.get('from') || defaultRange.from;
  const to = params.get('to') || defaultRange.to;

  return { tab, brandIds, platform, adFilter, preset, from, to };
}

function writeStateToUrl(state: GlobalFilterState) {
  const params = new URLSearchParams();
  if (state.tab !== 'overview') params.set('tab', state.tab);
  if (state.brandIds.length > 0) params.set('brandIds', state.brandIds.join(','));
  if (state.platform !== 'all') params.set('platform', state.platform);
  if (state.adFilter !== 'all') params.set('adFilter', state.adFilter);
  params.set('preset', state.preset);
  params.set('from', state.from);
  params.set('to', state.to);

  const nextUrl = `${window.location.pathname}?${params.toString()}`;
  window.history.replaceState(null, '', nextUrl);
}

export function useGlobalFilters() {
  const [state, setState] = useState<GlobalFilterState>(() => parseStateFromUrl());

  useEffect(() => {
    writeStateToUrl(state);
  }, [state]);

  useEffect(() => {
    const onPopState = () => setState(parseStateFromUrl());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const setTab = useCallback((tab: WorkspaceTab) => {
    setState((prev) => ({ ...prev, tab }));
  }, []);

  const setBrandIds = useCallback((brandIds: number[]) => {
    setState((prev) => ({ ...prev, brandIds }));
  }, []);

  const setPlatform = useCallback((platform: PlatformFilter) => {
    setState((prev) => ({ ...prev, platform }));
  }, []);

  const setAdFilter = useCallback((adFilter: AdFilter) => {
    setState((prev) => ({ ...prev, adFilter }));
  }, []);

  const toggleBrandId = useCallback((id: number) => {
    setState((prev) => {
      const exists = prev.brandIds.includes(id);
      return {
        ...prev,
        brandIds: exists
          ? prev.brandIds.filter((item) => item !== id)
          : [...prev.brandIds, id],
      };
    });
  }, []);

  const setPreset = useCallback((preset: Exclude<DatePreset, 'custom'>) => {
    const range = getPresetDates(preset);
    setState((prev) => ({
      ...prev,
      preset,
      from: range.from,
      to: range.to,
    }));
  }, []);

  const setCustomRange = useCallback((from: string, to: string) => {
    setState((prev) => ({
      ...prev,
      preset: 'custom',
      from,
      to,
    }));
  }, []);

  const resetFilters = useCallback(() => {
    const range = getPresetDates('30d');
    setState((prev) => ({
      ...prev,
      brandIds: [],
      platform: 'all',
      adFilter: 'all',
      preset: '30d',
      from: range.from,
      to: range.to,
    }));
  }, []);

  return {
    ...state,
    setTab,
    setBrandIds,
    setPlatform,
    setAdFilter,
    toggleBrandId,
    setPreset,
    setCustomRange,
    resetFilters,
  };
}
