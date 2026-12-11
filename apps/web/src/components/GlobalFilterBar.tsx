import { useEffect, useRef, useState } from 'react';
import {
  Calendar,
  Check,
  ChevronDown,
  Clock,
  FileDown,
  Filter,
  Loader2,
  RotateCcw,
} from 'lucide-react';
import type {
  AdFilter,
  BrandWithStats,
  PlatformFilter,
} from '@tiktok-workspace/shared';
import type { DatePreset } from '@/hooks/useGlobalFilters';
import { formatDateShort, formatRelativeTime } from '@/lib/formatters';
import { cn } from '@/lib/utils';
import { BrandAvatar } from './BrandAvatar';
import { Button } from './ui/button';

interface GlobalFilterBarProps {
  brands: BrandWithStats[];
  selectedBrandIds: number[];
  platform: PlatformFilter;
  adFilter: AdFilter;
  preset: DatePreset;
  from: string;
  to: string;
  lastSyncedAt: string | null;
  onToggleBrand: (id: number) => void;
  onSetBrandIds: (ids: number[]) => void;
  onSetPlatform: (platform: PlatformFilter) => void;
  onSetAdFilter: (adFilter: AdFilter) => void;
  onSetPreset: (preset: Exclude<DatePreset, 'custom'>) => void;
  onSetCustomRange: (from: string, to: string) => void;
  onReset: () => void;
  onExportPdf: () => void;
  exportingPdf?: boolean;
}

const PRESETS: Array<{ id: Exclude<DatePreset, 'custom'>; label: string }> = [
  { id: '5d', label: 'Last 5 Days' },
  { id: '14d', label: 'Last 14 Days' },
  { id: '30d', label: 'Last 30 Days' },
  { id: 'this_month', label: 'This Month' },
  { id: '90d', label: 'Last 90 Days' },
];

const PLATFORM_OPTIONS: Array<{ id: PlatformFilter; label: string }> = [
  { id: 'all', label: 'All Platforms' },
  { id: 'tiktok', label: 'TikTok' },
  { id: 'instagram', label: 'Instagram' },
];

export function GlobalFilterBar({
  brands,
  selectedBrandIds,
  platform,
  adFilter,
  preset,
  from,
  to,
  lastSyncedAt,
  onToggleBrand,
  onSetBrandIds,
  onSetPlatform,
  onSetAdFilter,
  onSetPreset,
  onSetCustomRange,
  onReset,
  onExportPdf,
  exportingPdf = false,
}: GlobalFilterBarProps) {
  const [brandOpen, setBrandOpen] = useState(false);
  const [dateOpen, setDateOpen] = useState(false);
  const [draftFrom, setDraftFrom] = useState(from);
  const [draftTo, setDraftTo] = useState(to);

  const brandRef = useRef<HTMLDivElement>(null);
  const dateRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDraftFrom(from);
    setDraftTo(to);
  }, [from, to]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (brandRef.current && !brandRef.current.contains(e.target as Node)) {
        setBrandOpen(false);
      }
      if (dateRef.current && !dateRef.current.contains(e.target as Node)) {
        setDateOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const activeBrands = brands.filter((b) => b.is_active === 1);
  const selectedLabel =
    selectedBrandIds.length === 0
      ? `All Brands (${activeBrands.length})`
      : selectedBrandIds.length === 1
        ? brands.find((b) => b.id === selectedBrandIds[0])?.brand_name ??
          '1 Brand'
        : `${selectedBrandIds.length} Brands`;

  const presetLabel =
    PRESETS.find((p) => p.id === preset)?.label ??
    `${formatDateShort(from)} – ${formatDateShort(to)}`;

  const compactRangeLabel = `${formatDateShort(from)} – ${formatDateShort(to)}`;

  const hasCustomFilters =
    selectedBrandIds.length > 0 ||
    platform !== 'all' ||
    adFilter !== 'all' ||
    preset !== '30d';

  return (
    <div className="sticky top-0 z-20 border-b border-slate-200/90 bg-white/95 px-4 py-2.5 backdrop-blur-md lg:px-8">
      <div className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-2">
        {/* Left: Primary Workspace Filters */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Platform Segmented Toggle */}
          <div
            role="group"
            aria-label="Platform filter"
            className="inline-flex h-8 items-center rounded-lg border border-slate-200 bg-slate-100/80 p-0.5 text-xs font-medium"
          >
            {PLATFORM_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={platform === opt.id}
                onClick={() => onSetPlatform(opt.id)}
                className={cn(
                  'h-full rounded-md px-2.5 whitespace-nowrap transition-colors',
                  platform === opt.id
                    ? opt.id === 'instagram'
                      ? 'bg-gradient-to-r from-pink-600 to-violet-600 text-white shadow-xs'
                      : 'bg-slate-900 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900',
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Traffic Type (Organic vs Ads/Iklan) Filter */}
          <select
            value={adFilter}
            onChange={(e) => onSetAdFilter(e.target.value as AdFilter)}
            aria-label="Traffic filter"
            className={cn(
              'h-8 rounded-lg border px-2.5 text-xs font-semibold shadow-xs transition-colors focus:border-blue-500 focus:outline-none',
              adFilter === 'ads'
                ? 'border-amber-300 bg-amber-50 text-amber-800'
                : adFilter === 'organic'
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50',
            )}
          >
            <option value="all">All Traffic</option>
            <option value="organic">Organic Only</option>
            <option value="ads">Ads / Iklan Only</option>
          </select>

          {/* Multi-Brand Dropdown */}
          <div className="relative" ref={brandRef}>
            <button
              type="button"
              onClick={() => {
                setBrandOpen((o) => !o);
                setDateOpen(false);
              }}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium shadow-xs transition-colors',
                selectedBrandIds.length > 0
                  ? 'border-blue-300 bg-blue-50/70 text-blue-800'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50',
              )}
            >
              <Filter className="h-3.5 w-3.5 opacity-70" />
              <span className="max-w-[140px] truncate">{selectedLabel}</span>
              <ChevronDown className="h-3.5 w-3.5 opacity-60" />
            </button>

            {brandOpen && (
              <div className="absolute left-0 mt-1.5 w-72 rounded-xl border border-slate-200 bg-white p-2 shadow-lg">
                <div className="mb-1.5 flex items-center justify-between px-2 py-1 text-xs font-medium text-slate-500">
                  <span>Filter by Brand</span>
                  <button
                    type="button"
                    onClick={() => onSetBrandIds([])}
                    className="text-blue-600 hover:underline"
                  >
                    All Active
                  </button>
                </div>

                {brands.length === 0 ? (
                  <p className="px-2 py-4 text-center text-xs text-slate-400">
                    No brands configured yet
                  </p>
                ) : (
                  <div className="max-h-64 space-y-0.5 overflow-y-auto">
                    {brands.map((brand) => {
                      const isChecked = selectedBrandIds.includes(brand.id);
                      return (
                        <button
                          key={brand.id}
                          type="button"
                          onClick={() => onToggleBrand(brand.id)}
                          className={cn(
                            'flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-left text-sm transition-colors',
                            isChecked
                              ? 'bg-blue-50 text-blue-900'
                              : 'hover:bg-slate-50 text-slate-700',
                          )}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <BrandAvatar
                              name={brand.brand_name}
                              avatarUrl={brand.avatar_url}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="truncate font-medium">
                                {brand.brand_name}
                              </div>
                              <div className="truncate text-[11px] text-slate-400">
                                TT @{brand.tiktok_username}
                                {brand.instagram_username
                                  ? ` · IG @${brand.instagram_username}`
                                  : ''}
                              </div>
                            </div>
                          </div>
                          <div
                            className={cn(
                              'flex h-4 w-4 shrink-0 items-center justify-center rounded border',
                              isChecked
                                ? 'border-blue-600 bg-blue-600 text-white'
                                : 'border-slate-300',
                            )}
                          >
                            {isChecked && <Check className="h-3 w-3" />}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Date Range Picker */}
          <div className="relative" ref={dateRef}>
            <button
              type="button"
              title={`Active date range: ${from} → ${to}`}
              onClick={() => {
                setDateOpen((o) => !o);
                setBrandOpen(false);
              }}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-50"
            >
              <Calendar className="h-3.5 w-3.5 text-slate-500" />
              <span className="whitespace-nowrap">{presetLabel}</span>
              {preset !== 'custom' && (
                <span className="hidden text-[11px] font-normal text-slate-400 2xl:inline">
                  ({compactRangeLabel})
                </span>
              )}
              <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
            </button>

            {dateOpen && (
              <div className="absolute left-0 mt-1.5 w-80 rounded-xl border border-slate-200 bg-white p-3 shadow-lg">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Quick Presets
                  </span>
                  <span className="text-[11px] font-medium text-slate-400">
                    {from} → {to}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {PRESETS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        onSetPreset(p.id);
                        setDateOpen(false);
                      }}
                      className={cn(
                        'rounded-lg px-2.5 py-1.5 text-left text-xs font-medium transition-colors',
                        preset === p.id
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200',
                      )}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>

                <div className="mt-3 border-t border-slate-100 pt-3">
                  <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Custom Range
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-500">
                        From
                      </label>
                      <input
                        type="date"
                        value={draftFrom}
                        max={draftTo}
                        onChange={(e) => setDraftFrom(e.target.value)}
                        className="w-full rounded-md border border-slate-200 px-2 py-1.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-500">
                        To
                      </label>
                      <input
                        type="date"
                        value={draftTo}
                        min={draftFrom}
                        onChange={(e) => setDraftTo(e.target.value)}
                        className="w-full rounded-md border border-slate-200 px-2 py-1.5 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
                      />
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="primary"
                    className="mt-2.5 w-full"
                    disabled={!draftFrom || !draftTo || draftFrom > draftTo}
                    onClick={() => {
                      onSetCustomRange(draftFrom, draftTo);
                      setDateOpen(false);
                    }}
                  >
                    Apply Custom Range
                  </Button>
                </div>
              </div>
            )}
          </div>

          {hasCustomFilters && (
            <button
              type="button"
              onClick={onReset}
              title="Reset all global filters"
              className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>
          )}
        </div>

        {/* Right: Sync Status + Overview PDF Snapshot */}
        <div className="ml-auto flex shrink-0 items-center gap-2.5">
          <div
            title={lastSyncedAt ? `Last synced: ${lastSyncedAt}` : 'Not synced yet'}
            className="hidden items-center gap-1.5 rounded-full bg-slate-100/80 px-2.5 py-1 text-[11px] text-slate-500 sm:inline-flex"
          >
            <Clock className="h-3 w-3 text-slate-400" />
            <span>Synced</span>
            <span className="font-semibold text-slate-700">
              {lastSyncedAt ? formatRelativeTime(lastSyncedAt) : '—'}
            </span>
          </div>

          <Button
            variant="primary"
            size="sm"
            disabled={exportingPdf || brands.length === 0}
            onClick={onExportPdf}
            title="Download executive overview PDF snapshot matching active filters"
          >
            {exportingPdf ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <FileDown className="h-3.5 w-3.5" />
            )}
            {exportingPdf ? 'Generating...' : 'Overview PDF'}
          </Button>
        </div>
      </div>
    </div>
  );
}
