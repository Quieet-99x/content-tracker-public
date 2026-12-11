import { useEffect, useMemo, useState } from 'react';
import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from '@tanstack/react-table';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Download,
  FileDown,
  Loader2,
  Megaphone,
  Music2,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Video,
  X,
} from 'lucide-react';
import type {
  BrandWithStats,
  ContentTypeFilter,
  DurationBucket,
  PerformanceTier,
  VideoSortField,
  VideoWithAnalytics,
} from '@tiktok-workspace/shared';
import {
  AdBadge,
  ContentTypeBadge,
  PlatformBadge,
} from '@/components/PlatformBadge';
import { VideoThumbnail } from '@/components/VideoThumbnail';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState, Skeleton } from '@/components/ui/empty-state';
import { useToggleVideoAdLabel, useVideos } from '@/hooks/useApiQueries';
import {
  fetchVideos,
  getVideosExportUrl,
  type GlobalFilterQuery,
} from '@/lib/api-client';
import {
  formatCompactNumber,
  formatDateShort,
  formatDuration,
  formatPercent,
  formatSignedNumber,
} from '@/lib/formatters';
import { cn } from '@/lib/utils';

function TierBadge({ tier }: { tier: PerformanceTier }) {
  if (tier === 'outperformer') {
    return <Badge variant="success">Outperformer</Badge>;
  }
  if (tier === 'underperformer') {
    return <Badge variant="danger">Underperformer</Badge>;
  }
  return <Badge variant="default">Normal</Badge>;
}

function IgUnavailableDash() {
  return (
    <span
      className="cursor-help text-slate-400"
      title="Not available on public IG"
    >
      —
    </span>
  );
}

export function ContentExplorerPage({
  filters,
  brands,
  onNotify,
}: {
  filters: GlobalFilterQuery;
  brands: BrandWithStats[];
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}) {
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [contentType, setContentType] = useState<ContentTypeFilter>('all');
  const [duration, setDuration] = useState<'all' | DurationBucket>('all');
  const [tier, setTier] = useState<'all' | PerformanceTier>('all');
  const [sortBy, setSortBy] = useState<VideoSortField>('er');
  const [order, setOrder] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [exportingContentPdf, setExportingContentPdf] = useState(false);
  const limit = 20;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    setPage(1);
  }, [
    filters.brandIds,
    filters.platform,
    filters.adFilter,
    filters.from,
    filters.to,
    contentType,
    duration,
    tier,
    sortBy,
    order,
  ]);

  const tableQuery = {
    contentType,
    sortBy,
    order,
    duration,
    tier,
    search: debouncedSearch,
    page,
    limit,
  };

  const { data, isLoading, error } = useVideos(filters, tableQuery);
  const toggleAdMutation = useToggleVideoAdLabel();

  const exportUrl = getVideosExportUrl(filters, {
    contentType,
    sortBy,
    order,
    duration,
    tier,
    search: debouncedSearch,
  });

  const handleExportContentPdf = async () => {
    setExportingContentPdf(true);
    try {
      const [allRes, pdfModule] = await Promise.all([
        fetchVideos(filters, {
          contentType,
          sortBy,
          order,
          duration,
          tier,
          search: debouncedSearch,
          page: 1,
          limit: 200,
        }),
        import('@/lib/pdf-export'),
      ]);

      const filename = pdfModule.generateContentSnapshotPdf({
        filters,
        tableMeta: {
          contentType,
          duration,
          tier,
          search: debouncedSearch,
          sortBy,
          order,
        },
        brands,
        items: allRes.items,
        totalMatching: allRes.total,
      });
      onNotify(`Content Snapshot PDF downloaded: ${filename}`, 'success');
    } catch (err) {
      onNotify(
        err instanceof Error
          ? err.message
          : 'Failed to generate Content Snapshot PDF',
        'error',
      );
    } finally {
      setExportingContentPdf(false);
    }
  };

  const columns = useMemo<ColumnDef<VideoWithAnalytics>[]>(
    () => [
      {
        id: 'content',
        header: 'Content',
        cell: ({ row }) => {
          const v = row.original;
          return (
            <div className="flex items-start gap-3 min-w-[300px] max-w-[400px]">
              <VideoThumbnail
                coverUrl={v.cover_url}
                alt={v.caption || v.brand_name}
                className="h-16 w-12"
                compact
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="info" className="text-[10px] px-2 py-0">
                    {v.brand_name}
                  </Badge>
                  <PlatformBadge platform={v.platform} compact />
                  <ContentTypeBadge contentType={v.content_type} />
                  <AdBadge
                    isAd={v.is_ad}
                    adSource={v.ad_source}
                    adStatus={v.ad_status}
                  />
                  <button
                    type="button"
                    disabled={toggleAdMutation.isPending}
                    onClick={() =>
                      toggleAdMutation.mutate(
                        { videoId: v.video_id, isAd: !v.is_ad },
                        {
                          onSuccess: () =>
                            onNotify(
                              v.is_ad
                                ? 'Removed ADS label (marked Organic)'
                                : 'Tagged content as ADS / Iklan',
                              'success',
                            ),
                        },
                      )
                    }
                    className={cn(
                      'inline-flex items-center gap-0.5 rounded px-1 py-0 text-[10px] font-medium transition-colors',
                      v.is_ad
                        ? 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
                        : 'text-slate-400 hover:bg-amber-50 hover:text-amber-700',
                    )}
                    title={
                      v.is_ad
                        ? 'Click to unmark as Ads (switch to Organic)'
                        : 'Click to manually tag as Ads / Spark Ad'
                    }
                  >
                    <Megaphone className="h-3 w-3" />
                    {v.is_ad ? 'Unmark' : '+Ads'}
                  </button>
                  <a
                    href={v.video_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center text-[11px] text-slate-400 hover:text-blue-600"
                    title={
                      v.platform === 'instagram'
                        ? 'Open post on Instagram'
                        : 'Open video on TikTok'
                    }
                  >
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </a>
                </div>
                <p className="mt-1 line-clamp-2 text-xs font-medium text-slate-800">
                  {v.caption || 'No caption'}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                  {v.music_name && (
                    <span className="inline-flex items-center gap-1 truncate max-w-[180px]">
                      <Music2 className="h-3 w-3 shrink-0" />
                      <span className="truncate">{v.music_name}</span>
                    </span>
                  )}
                  {v.hashtags.slice(0, 2).map((tag) => (
                    <span key={tag} className="text-blue-500">
                      #{tag}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: 'published_at',
        header: 'Published',
        cell: ({ row }) => (
          <span className="whitespace-nowrap text-xs text-slate-600">
            {formatDateShort(row.original.published_at)}
          </span>
        ),
      },
      {
        accessorKey: 'duration_sec',
        header: 'Duration',
        cell: ({ row }) => {
          const v = row.original;
          if (v.content_type === 'image' || v.content_type === 'carousel') {
            return <span className="text-xs text-slate-400">—</span>;
          }
          return (
            <span className="whitespace-nowrap font-mono text-xs text-slate-600">
              {formatDuration(v.duration_sec)}
            </span>
          );
        },
      },
      {
        accessorKey: 'latest_views',
        header: 'Views',
        cell: ({ row }) => {
          const v = row.original;
          if (v.content_type === 'image' || v.content_type === 'carousel') {
            return (
              <span
                className="cursor-help text-slate-400"
                title="Views do not apply to static Instagram Image/Carousel posts"
              >
                —
              </span>
            );
          }
          return (
            <span className="font-semibold text-slate-900">
              {formatCompactNumber(v.latest_views)}
            </span>
          );
        },
      },
      {
        accessorKey: 'views_delta',
        header: 'Δ Views',
        cell: ({ row }) => {
          const v = row.original;
          if (v.content_type === 'image' || v.content_type === 'carousel') {
            return <span className="text-xs text-slate-400">—</span>;
          }
          const delta = v.views_delta;
          if (delta === null || delta === undefined) {
            return <span className="text-xs text-slate-400">—</span>;
          }
          return (
            <span
              className={cn(
                'whitespace-nowrap text-xs font-semibold',
                delta > 0
                  ? 'text-emerald-600'
                  : delta < 0
                    ? 'text-rose-600'
                    : 'text-slate-500',
              )}
            >
              {formatSignedNumber(delta)}
            </span>
          );
        },
      },
      {
        accessorKey: 'latest_likes',
        header: 'Likes',
        cell: ({ row }) => formatCompactNumber(row.original.latest_likes),
      },
      {
        accessorKey: 'latest_comments',
        header: 'Comments',
        cell: ({ row }) => formatCompactNumber(row.original.latest_comments),
      },
      {
        accessorKey: 'latest_shares',
        header: 'Shares',
        cell: ({ row }) =>
          row.original.platform === 'instagram' ? (
            <IgUnavailableDash />
          ) : (
            formatCompactNumber(row.original.latest_shares)
          ),
      },
      {
        accessorKey: 'latest_saves',
        header: 'Saves',
        cell: ({ row }) =>
          row.original.platform === 'instagram' ? (
            <IgUnavailableDash />
          ) : (
            formatCompactNumber(row.original.latest_saves)
          ),
      },
      {
        accessorKey: 'latest_er',
        header: 'ER%',
        cell: ({ row }) => {
          const v = row.original;
          const isByFollowers = v.erBasis === 'followers';
          const tooltip = isByFollowers
            ? 'ER by Followers: (Likes + Comments) / Followers × 100'
            : v.platform === 'instagram'
              ? 'ER by Views (IG Reel): (Likes + Comments) / Views × 100'
              : 'ER by Views (TikTok): (Likes + Comments + Shares + Saves) / Views × 100';
          return (
            <span
              title={tooltip}
              className="inline-flex cursor-help items-center gap-1 font-bold text-blue-700"
            >
              {formatPercent(v.latest_er, 2)}
              {isByFollowers && (
                <span className="rounded bg-pink-50 px-1 text-[9px] font-semibold text-pink-700 ring-1 ring-pink-200">
                  F
                </span>
              )}
            </span>
          );
        },
      },
      {
        accessorKey: 'latest_save_rate',
        header: 'Save %',
        cell: ({ row }) =>
          row.original.platform === 'instagram' ? (
            <IgUnavailableDash />
          ) : (
            formatPercent(row.original.latest_save_rate, 2)
          ),
      },
      {
        accessorKey: 'latest_share_rate',
        header: 'Share %',
        cell: ({ row }) =>
          row.original.platform === 'instagram' ? (
            <IgUnavailableDash />
          ) : (
            formatPercent(row.original.latest_share_rate, 2)
          ),
      },
      {
        accessorKey: 'performanceTier',
        header: 'Tier',
        cell: ({ row }) => <TierBadge tier={row.original.performanceTier} />,
      },
    ],
    [toggleAdMutation.isPending],
  );

  const table = useReactTable({
    data: data?.items ?? [],
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  const hasLocalFilters =
    searchInput.trim().length > 0 ||
    contentType !== 'all' ||
    duration !== 'all' ||
    tier !== 'all';

  const handleResetLocalFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setContentType('all');
    setDuration('all');
    setTier('all');
  };

  return (
    <div className="space-y-4">
      {/* Sub-Filter & Action Toolbar */}
      <Card>
        <CardContent className="space-y-3 p-4">
          {/* Row 1: Search (Left) aligned with Primary Actions (Right) */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative w-full sm:max-w-sm lg:max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search caption, #hashtag, music..."
                aria-label="Search posts by caption, hashtag, or music"
                className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-8 text-sm text-slate-800 placeholder:text-slate-400 transition-colors focus:border-blue-500 focus:outline-none"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => setSearchInput('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
              <Button
                variant="primary"
                size="default"
                disabled={exportingContentPdf || (data?.total ?? 0) === 0}
                onClick={handleExportContentPdf}
                title="Download Content-Oriented PDF with Win/Bad audit on Page 1 & clickable Go To Link buttons"
              >
                {exportingContentPdf ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <FileDown className="h-4 w-4" />
                )}
                {exportingContentPdf ? 'Generating...' : 'Content Snapshot PDF'}
              </Button>

              <a
                href={exportUrl}
                download
                className="inline-flex h-9 items-center gap-2 rounded-lg bg-slate-900 px-4 text-sm font-medium text-white shadow-xs transition-colors hover:bg-slate-800"
              >
                <Download className="h-4 w-4" />
                Export CSV
              </a>
            </div>
          </div>

          {/* Row 2: Inline Dropdown Filters & Sort (Left) + Result Count (Right) */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-100 pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="hidden items-center gap-1 text-xs font-medium text-slate-400 sm:inline-flex">
                <SlidersHorizontal className="h-3.5 w-3.5" />
              </span>

              <select
                value={contentType}
                onChange={(e) =>
                  setContentType(e.target.value as ContentTypeFilter)
                }
                aria-label="Content type filter"
                className={cn(
                  'h-8 rounded-lg border px-2.5 text-xs font-medium transition-colors focus:border-blue-500 focus:outline-none',
                  contentType !== 'all'
                    ? 'border-blue-300 bg-blue-50/70 text-blue-800'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50',
                )}
              >
                <option value="all">All Types</option>
                <option value="video">TikTok Video</option>
                <option value="reel">IG Reel</option>
                <option value="image">IG Image</option>
                <option value="carousel">IG Carousel</option>
              </select>

              <select
                value={duration}
                onChange={(e) =>
                  setDuration(e.target.value as 'all' | DurationBucket)
                }
                aria-label="Duration filter"
                className={cn(
                  'h-8 rounded-lg border px-2.5 text-xs font-medium transition-colors focus:border-blue-500 focus:outline-none',
                  duration !== 'all'
                    ? 'border-blue-300 bg-blue-50/70 text-blue-800'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50',
                )}
              >
                <option value="all">All Durations</option>
                <option value="short">Short (&lt;15s)</option>
                <option value="medium">Medium (15–60s)</option>
                <option value="long">Long (&gt;60s)</option>
              </select>

              <select
                value={tier}
                onChange={(e) =>
                  setTier(e.target.value as 'all' | PerformanceTier)
                }
                aria-label="Performance tier filter"
                className={cn(
                  'h-8 rounded-lg border px-2.5 text-xs font-medium transition-colors focus:border-blue-500 focus:outline-none',
                  tier !== 'all'
                    ? 'border-blue-300 bg-blue-50/70 text-blue-800'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50',
                )}
              >
                <option value="all">All Tiers</option>
                <option value="outperformer">Outperformer (≥1.5× avg)</option>
                <option value="normal">Normal</option>
                <option value="underperformer">Underperformer (&lt;0.5× avg)</option>
              </select>

              <span
                aria-hidden="true"
                className="mx-0.5 hidden h-4 w-px bg-slate-200 sm:block"
              />

              {/* Joined Sort Select + Direction Toggle */}
              <div className="inline-flex items-center">
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as VideoSortField)}
                  aria-label="Sort by"
                  className="h-8 rounded-l-lg rounded-r-none border border-r-0 border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 focus:z-10 focus:border-blue-500 focus:outline-none"
                >
                  <option value="er">Sort: ER%</option>
                  <option value="views">Sort: Views</option>
                  <option value="views_delta">Sort: Δ Views</option>
                  <option value="likes">Sort: Likes</option>
                  <option value="saves">Sort: Saves</option>
                  <option value="shares">Sort: Shares</option>
                  <option value="comments">Sort: Comments</option>
                  <option value="published_at">Sort: Published Date</option>
                </select>
                <button
                  type="button"
                  onClick={() => setOrder((o) => (o === 'desc' ? 'asc' : 'desc'))}
                  title={order === 'desc' ? 'Sorted descending (click to reverse)' : 'Sorted ascending (click to reverse)'}
                  aria-label={order === 'desc' ? 'Sort ascending' : 'Sort descending'}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-r-lg rounded-l-none border border-slate-200 bg-slate-50 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus:z-10 focus:border-blue-500 focus:outline-none"
                >
                  {order === 'desc' ? (
                    <ArrowDown className="h-3.5 w-3.5" />
                  ) : (
                    <ArrowUp className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>

              {hasLocalFilters && (
                <button
                  type="button"
                  onClick={handleResetLocalFilters}
                  className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
                >
                  <RotateCcw className="h-3 w-3" />
                  Clear
                </button>
              )}
            </div>

            <div className="ml-auto text-xs font-medium text-slate-500 tabular-nums">
              {isLoading
                ? 'Loading...'
                : `${formatCompactNumber(data?.total ?? 0)} ${(data?.total ?? 0) === 1 ? 'post' : 'posts'}`}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Data Table */}
      <Card className="overflow-hidden">
        {isLoading ? (
          <div className="space-y-3 p-5">
            {[1, 2, 3, 4, 5].map((n) => (
              <Skeleton key={n} className="h-14 w-full" />
            ))}
          </div>
        ) : error ? (
          <div className="p-6">
            <EmptyState
              title="Failed to load content"
              description={error instanceof Error ? error.message : 'API error'}
            />
          </div>
        ) : !data || data.items.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<Video className="h-6 w-6" />}
              title="No content matches your filters"
              description="Try widening the date range, clearing the search query, or switching platform/type/tier filters."
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50/90 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {table.getHeaderGroups().map((hg) => (
                    <tr key={hg.id}>
                      {hg.headers.map((header) => (
                        <th
                          key={header.id}
                          className="whitespace-nowrap px-4 py-3"
                        >
                          {header.isPlaceholder
                            ? null
                            : flexRender(
                                header.column.columnDef.header,
                                header.getContext(),
                              )}
                        </th>
                      ))}
                    </tr>
                  ))}
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {table.getRowModel().rows.map((row) => (
                    <tr
                      key={row.id}
                      className="transition-colors hover:bg-slate-50/80"
                    >
                      {row.getVisibleCells().map((cell) => (
                        <td
                          key={cell.id}
                          className="px-4 py-3 align-middle text-slate-700"
                        >
                          {flexRender(
                            cell.column.columnDef.cell,
                            cell.getContext(),
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/60 px-4 py-3 text-xs text-slate-600">
              <span>
                Showing{' '}
                <strong>
                  {(data.page - 1) * data.limit + 1}–
                  {Math.min(data.page * data.limit, data.total)}
                </strong>{' '}
                of <strong>{data.total}</strong> items ·{' '}
                <span className="text-slate-400">
                  ER badge <strong className="text-pink-700">F</strong> = by Followers (IG Photo/Carousel)
                </span>
              </span>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={data.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  Prev
                </Button>
                <span className="font-medium">
                  Page {data.page} / {data.totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={data.page >= data.totalPages}
                  onClick={() =>
                    setPage((p) => Math.min(data.totalPages, p + 1))
                  }
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
