import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Bookmark,
  Eye,
  Flame,
  Heart,
  MessageCircle,
  Share2,
  Sparkles,
  TrendingUp,
  Users,
  Video,
} from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { TopVideoMetric } from '@tiktok-workspace/shared';
import { BrandAvatar } from '@/components/BrandAvatar';
import {
  AdBadge,
  ContentTypeBadge,
  PlatformBadge,
} from '@/components/PlatformBadge';
import { VideoThumbnail } from '@/components/VideoThumbnail';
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
import { useOverview, useSeedMockData } from '@/hooks/useApiQueries';
import type { GlobalFilterQuery } from '@/lib/api-client';
import {
  formatCompactNumber,
  formatDateShort,
  formatPercent,
  formatSignedNumber,
  formatSignedPercent,
} from '@/lib/formatters';
import { cn } from '@/lib/utils';

const BRAND_COLORS = [
  '#2563eb',
  '#db2777',
  '#0d9488',
  '#d97706',
  '#7c3aed',
  '#0891b2',
  '#e11d48',
  '#4f46e5',
];

export function OverviewPage({
  filters,
  onNavigateAdmin,
}: {
  filters: GlobalFilterQuery;
  onNavigateAdmin: () => void;
}) {
  const [growthMode, setGrowthMode] = useState<'absolute' | 'percentage'>(
    'absolute',
  );
  const [trendMetric, setTrendMetric] = useState<'followers' | 'totalLikes'>(
    'followers',
  );
  const [topBy, setTopBy] = useState<TopVideoMetric>('er');

  const { data, isLoading, error } = useOverview(filters, topBy);
  const seedMutation = useSeedMockData();

  const sortedLeaderboard = useMemo(() => {
    if (!data?.profileGrowthLeaderboard) return [];
    return [...data.profileGrowthLeaderboard].sort((a, b) =>
      growthMode === 'absolute'
        ? b.netGrowth - a.netGrowth
        : b.growthPct - a.growthPct,
    );
  }, [data?.profileGrowthLeaderboard, growthMode]);

  const { chartData, brandSeries } = useMemo(() => {
    if (!data?.trendSeries || data.trendSeries.length === 0) {
      return {
        chartData: [],
        brandSeries: [] as Array<{ key: string; name: string }>,
      };
    }
    const showPlatformSuffix = filters.platform === 'all';
    const seriesMap = new Map<string, string>();
    const dateMap = new Map<string, Record<string, string | number>>();

    for (const point of data.trendSeries) {
      const key = `b_${point.brandId}_${point.platform}`;
      const label = showPlatformSuffix
        ? `${point.brandName} (${point.platform === 'instagram' ? 'IG' : 'TT'})`
        : point.brandName;
      seriesMap.set(key, label);
      const existing = dateMap.get(point.date) ?? { date: point.date };
      existing[key] =
        trendMetric === 'followers' ? point.followers : point.totalLikes;
      dateMap.set(point.date, existing);
    }

    const rows = Array.from(dateMap.values()).sort((a, b) =>
      String(a.date).localeCompare(String(b.date)),
    );

    const series = Array.from(seriesMap.entries()).map(([key, name]) => ({
      key,
      name,
    }));

    return { chartData: rows, brandSeries: series };
  }, [data?.trendSeries, trendMetric, filters.platform]);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-32 w-full" />
          ))}
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          <Skeleton className="h-80 w-full" />
          <Skeleton className="h-80 w-full" />
        </div>
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  if (error) {
    return (
      <EmptyState
        title="Failed to load overview analytics"
        description={error instanceof Error ? error.message : 'Unknown API error'}
      />
    );
  }

  if (
    !data ||
    (data.profileGrowthLeaderboard.length === 0 && data.topVideos.length === 0)
  ) {
    return (
      <EmptyState
        icon={<Sparkles className="h-6 w-6" />}
        title="No analytics data yet"
        description="Seed realistic 3-brand mock data (TikTok + Instagram) to test the dashboard right away, or configure your brands in Workspace & Sync Control."
        action={
          <div className="flex flex-wrap justify-center gap-2.5">
            <Button
              variant="primary"
              disabled={seedMutation.isPending}
              onClick={() => seedMutation.mutate('all')}
            >
              {seedMutation.isPending
                ? 'Seeding Mock Data...'
                : 'Seed Mock Data (TikTok + IG)'}
            </Button>
            <Button variant="outline" onClick={onNavigateAdmin}>
              Go to Workspace & Sync Control
            </Button>
          </div>
        }
      />
    );
  }

  const { kpis } = data;

  return (
    <div className="space-y-6">
      {/* Row 1: 4 KPI Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Total Followers
              </span>
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                <Users className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-2.5">
              <span className="text-2xl font-bold tracking-tight text-slate-900">
                {formatCompactNumber(kpis.totalFollowers)}
              </span>
              {kpis.isBaseline ? (
                <Badge variant="default">Baseline</Badge>
              ) : (
                <Badge variant={kpis.followerGrowth >= 0 ? 'success' : 'danger'}>
                  {formatSignedNumber(kpis.followerGrowth)} (
                  {formatSignedPercent(kpis.followerGrowthPct)})
                </Badge>
              )}
            </div>
            <p className="mt-1.5 text-xs text-slate-500">
              {kpis.isBaseline
                ? 'Waiting for next 5-day sync to compute delta'
                : 'Net follower growth in selected range'}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Total Video/Reel Views
              </span>
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-50 text-violet-600">
                <Eye className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-2xl font-bold tracking-tight text-slate-900">
                {formatCompactNumber(kpis.totalViews)}
              </span>
            </div>
            <p className="mt-1.5 text-xs text-slate-500">
              Across tracked videos & reels in period
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Avg Engagement Rate
              </span>
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-50 text-rose-600">
                <Flame className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-2xl font-bold tracking-tight text-slate-900">
                {formatPercent(kpis.avgEr)}
              </span>
              <Badge variant={kpis.avgEr >= 10 ? 'success' : 'info'}>
                {kpis.avgEr >= 10 ? 'Strong' : 'Steady'}
              </Badge>
            </div>
            <p className="mt-1.5 text-xs text-slate-500">
              By Views (TT / IG Reel) & by Followers (IG Photo)
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Content & Avg Views
              </span>
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                <Video className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-2xl font-bold tracking-tight text-slate-900">
                {kpis.totalVideos}
              </span>
              <span className="text-sm font-medium text-slate-500">
                · {formatCompactNumber(kpis.avgViewsPerVideo)} avg
              </span>
            </div>
            <p className="mt-1.5 text-xs text-slate-500">
              Total posts tracked & avg views per video/reel
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Row 2: Growth Leaderboard + Multi-Brand Trend Chart */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Top Profile Account Growth</CardTitle>
              <CardDescription>
                Follower velocity per brand & platform
              </CardDescription>
            </div>
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs font-medium">
              <button
                type="button"
                onClick={() => setGrowthMode('absolute')}
                className={cn(
                  'rounded-md px-2.5 py-1 transition-colors',
                  growthMode === 'absolute'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800',
                )}
              >
                Absolute (+)
              </button>
              <button
                type="button"
                onClick={() => setGrowthMode('percentage')}
                className={cn(
                  'rounded-md px-2.5 py-1 transition-colors',
                  growthMode === 'percentage'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800',
                )}
              >
                Percentage (%)
              </button>
            </div>
          </CardHeader>
          <CardContent className="max-h-80 space-y-2.5 overflow-y-auto">
            {sortedLeaderboard.map((item, idx) => (
              <div
                key={`${item.brandId}_${item.platform}`}
                className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/60 px-3.5 py-3 transition-colors hover:bg-slate-50"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-200/80 text-xs font-bold text-slate-700">
                    {idx + 1}
                  </span>
                  <BrandAvatar
                    name={item.brandName}
                    avatarUrl={item.avatarUrl}
                    size="md"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-semibold text-slate-900">
                        {item.brandName}
                      </span>
                      <PlatformBadge platform={item.platform} compact />
                    </div>
                    <div className="truncate text-xs text-slate-500">
                      @{item.username} · {formatCompactNumber(item.endFollowers)}{' '}
                      followers
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0 pl-2">
                  {item.isBaseline ? (
                    <Badge variant="default">Baseline</Badge>
                  ) : (
                    <>
                      <div
                        className={cn(
                          'text-sm font-bold',
                          item.netGrowth >= 0
                            ? 'text-emerald-600'
                            : 'text-rose-600',
                        )}
                      >
                        {growthMode === 'absolute'
                          ? formatSignedNumber(item.netGrowth)
                          : formatSignedPercent(item.growthPct)}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {growthMode === 'absolute'
                          ? formatSignedPercent(item.growthPct)
                          : formatSignedNumber(item.netGrowth)}{' '}
                        · {item.videosPublished} posts
                      </div>
                    </>
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Multi-Brand Growth Trend</CardTitle>
              <CardDescription>
                5-day snapshot trajectory per brand & platform
              </CardDescription>
            </div>
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs font-medium">
              <button
                type="button"
                onClick={() => setTrendMetric('followers')}
                className={cn(
                  'rounded-md px-2.5 py-1 transition-colors',
                  trendMetric === 'followers'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800',
                )}
              >
                Followers
              </button>
              <button
                type="button"
                onClick={() => setTrendMetric('totalLikes')}
                className={cn(
                  'rounded-md px-2.5 py-1 transition-colors',
                  trendMetric === 'totalLikes'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800',
                )}
              >
                Total Likes
              </button>
            </div>
          </CardHeader>
          <CardContent>
            {chartData.length === 0 ? (
              <div className="flex h-64 items-center justify-center text-sm text-slate-400">
                No snapshot points in the selected date range.
              </div>
            ) : (
              <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={chartData}
                    margin={{ top: 10, right: 16, left: 4, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis
                      dataKey="date"
                      tick={{ fontSize: 12, fill: '#64748b' }}
                      tickFormatter={(val: string) => val.slice(5)}
                    />
                    <YAxis
                      tick={{ fontSize: 12, fill: '#64748b' }}
                      tickFormatter={(val: number) => formatCompactNumber(val)}
                      width={56}
                    />
                    <Tooltip
                      contentStyle={{
                        borderRadius: '10px',
                        borderColor: '#e2e8f0',
                        fontSize: '12px',
                      }}
                      formatter={(value: number, name: string) => [
                        formatCompactNumber(Number(value)),
                        name,
                      ]}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    {brandSeries.map((series, idx) => (
                      <Line
                        key={series.key}
                        type="monotone"
                        dataKey={series.key}
                        name={series.name}
                        stroke={BRAND_COLORS[idx % BRAND_COLORS.length]}
                        strokeWidth={2.5}
                        dot={{ r: 4 }}
                        activeDot={{ r: 6 }}
                      />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Row 3: Top Engagement Content Spotlight */}
      <Card>
        <CardHeader className="flex-col gap-3 sm:flex-row sm:items-center sm:justify-between space-y-0">
          <div>
            <CardTitle className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-blue-600" />
              Top Engagement Content Spotlight
            </CardTitle>
            <CardDescription>
              Top 5 highest-performing posts in the active filter range
            </CardDescription>
          </div>
          <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs font-medium">
            {(
              [
                { id: 'er', label: 'Top ER%' },
                { id: 'views', label: 'Top Views' },
                { id: 'saves', label: 'Top Saves' },
                { id: 'shares', label: 'Top Shares' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTopBy(opt.id)}
                className={cn(
                  'rounded-md px-2.5 py-1 transition-colors',
                  topBy === opt.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800',
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </CardHeader>
        <CardContent>
          {data.topVideos.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-400">
              No content published within the selected date range.
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
              {data.topVideos.map((video) => {
                const isIg = video.platform === 'instagram';
                const isStaticIg =
                  isIg &&
                  (video.content_type === 'image' ||
                    video.content_type === 'carousel');

                return (
                  <div
                    key={video.video_id}
                    className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition-shadow hover:shadow-md"
                  >
                    <div className="relative">
                      <VideoThumbnail
                        coverUrl={video.cover_url}
                        alt={video.caption || video.brand_name}
                        durationSec={isStaticIg ? 0 : video.duration_sec}
                        className="aspect-[4/5] w-full rounded-none"
                      />
                      <div className="absolute left-2 top-2 flex flex-wrap items-center gap-1">
                        <Badge className="bg-slate-950/75 text-white backdrop-blur-sm">
                          {video.brand_name}
                        </Badge>
                        <PlatformBadge
                          platform={video.platform}
                          compact
                          className={
                            isIg
                              ? 'bg-pink-600/90 text-white ring-0'
                              : 'bg-slate-950/80 text-white'
                          }
                        />
                      </div>
                      <div className="absolute right-2 top-2">
                        <Badge
                          variant="success"
                          className="shadow-xs"
                          title={
                            video.erBasis === 'followers'
                              ? 'ER by Followers: (Likes + Comments) / Followers'
                              : 'ER by Views'
                          }
                        >
                          {formatPercent(video.latest_er, 1)}{' '}
                          {video.erBasis === 'followers' ? 'ER (F)' : 'ER'}
                        </Badge>
                      </div>
                    </div>

                    <div className="flex flex-1 flex-col p-3">
                      <div className="mb-1 flex items-center justify-between gap-1">
                        <div className="flex flex-wrap items-center gap-1">
                          <ContentTypeBadge contentType={video.content_type} />
                          <AdBadge
                            isAd={video.is_ad}
                            adSource={video.ad_source}
                            adStatus={video.ad_status}
                          />
                        </div>
                        <span className="text-[11px] text-slate-400">
                          {formatDateShort(video.published_at)}
                        </span>
                      </div>
                      <p className="line-clamp-2 text-xs font-medium text-slate-800">
                        {video.caption || 'No caption'}
                      </p>

                      {isStaticIg ? (
                        <div className="mt-auto grid grid-cols-2 gap-x-2 gap-y-1.5 border-t border-slate-100 pt-2.5 text-[11px] text-slate-600">
                          <span className="flex items-center gap-1 font-medium text-slate-800">
                            <Heart className="h-3 w-3 text-rose-500" />
                            {formatCompactNumber(video.latest_likes)} Likes
                          </span>
                          <span className="flex items-center gap-1">
                            <MessageCircle className="h-3 w-3 text-blue-500" />
                            {formatCompactNumber(video.latest_comments)} Cmts
                          </span>
                          <span className="col-span-2 text-[10px] font-medium text-pink-700">
                            ER (by Followers): {formatPercent(video.latest_er, 2)}
                          </span>
                        </div>
                      ) : (
                        <div className="mt-auto grid grid-cols-2 gap-x-2 gap-y-1.5 border-t border-slate-100 pt-2.5 text-[11px] text-slate-600">
                          <span className="flex items-center gap-1">
                            <Eye className="h-3 w-3 text-slate-400" />
                            {formatCompactNumber(video.latest_views)}
                          </span>
                          <span className="flex items-center gap-1">
                            <Heart className="h-3 w-3 text-rose-400" />
                            {formatCompactNumber(video.latest_likes)}
                          </span>
                          {isIg ? (
                            <span className="col-span-2 flex items-center gap-1 text-slate-500">
                              <MessageCircle className="h-3 w-3 text-blue-500" />
                              {formatCompactNumber(video.latest_comments)} Comments
                            </span>
                          ) : (
                            <>
                              <span className="flex items-center gap-1">
                                <Bookmark className="h-3 w-3 text-amber-500" />
                                {formatCompactNumber(video.latest_saves)}
                              </span>
                              <span className="flex items-center gap-1">
                                <Share2 className="h-3 w-3 text-blue-500" />
                                {formatCompactNumber(video.latest_shares)}
                              </span>
                            </>
                          )}
                        </div>
                      )}

                      <a
                        href={video.video_url}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-2.5 inline-flex items-center justify-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-200"
                      >
                        {isIg ? 'Open on Instagram' : 'Open on TikTok'}
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
