import { BarChart3, CalendarDays, Clock3, Layers, Split } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BrandAvatar } from '@/components/BrandAvatar';
import { PlatformBadge } from '@/components/PlatformBadge';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { EmptyState, Skeleton } from '@/components/ui/empty-state';
import { useBrandCompare } from '@/hooks/useApiQueries';
import type { GlobalFilterQuery } from '@/lib/api-client';
import {
  formatCompactNumber,
  formatPercent,
  formatSignedNumber,
  formatSignedPercent,
} from '@/lib/formatters';

export function BrandDeepDivePage({
  filters,
}: {
  filters: GlobalFilterQuery;
}) {
  const { data, isLoading, error } = useBrandCompare(filters);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid gap-4 md:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-52 w-full" />
          ))}
        </div>
        <Skeleton className="h-80 w-full" />
        <div className="grid gap-6 lg:grid-cols-2">
          <Skeleton className="h-72 w-full" />
          <Skeleton className="h-72 w-full" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <EmptyState
        title="Failed to load brand comparison"
        description={error instanceof Error ? error.message : 'Unknown error'}
      />
    );
  }

  if (!data || data.brands.length === 0) {
    return (
      <EmptyState
        icon={<Layers className="h-6 w-6" />}
        title="No brands available for comparison"
        description="Add or activate at least one brand in Workspace & Sync Control, or seed mock data to explore head-to-head analytics."
      />
    );
  }

  const bestDay = [...data.aggregateDayOfWeek].sort(
    (a, b) => b.avgViews - a.avgViews,
  )[0];
  const bestDuration = [...data.aggregateDuration].sort(
    (a, b) => b.avgViews - a.avgViews,
  )[0];

  const comparisonChartData = data.brands.map((b) => ({
    name: b.brandName,
    avgViews: b.avgViews,
    avgEr: b.avgEr,
    avgSaveRate: b.avgSaveRate,
  }));

  const showCrossPlatformSplit =
    filters.platform === 'all' &&
    data.crossPlatformSplits.length > 0 &&
    (filters.brandIds.length === 1 || data.crossPlatformSplits.length === 1);

  const focusedSplit = showCrossPlatformSplit
    ? data.crossPlatformSplits[0]
    : null;

  return (
    <div className="space-y-6">
      {/* Cross-Platform Split (TikTok vs Instagram) when 1 brand selected with All Platforms */}
      {focusedSplit && (
        <Card className="border-blue-200/80 bg-gradient-to-br from-white via-white to-slate-50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Split className="h-4 w-4 text-blue-600" />
              Cross-Platform Split — {focusedSplit.brandName} (TikTok vs Instagram)
            </CardTitle>
            <CardDescription>
              Compare audience size, engagement rate, and content output across both platforms
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 md:grid-cols-2">
              {/* TikTok Card */}
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <PlatformBadge platform="tiktok" />
                    <span className="text-xs text-slate-500">
                      @{focusedSplit.tiktok.username ?? '—'}
                    </span>
                  </div>
                  {focusedSplit.tiktok.avgEr >= focusedSplit.instagram.avgEr &&
                    focusedSplit.tiktok.totalContent > 0 && (
                      <Badge variant="success">Higher ER%</Badge>
                    )}
                </div>
                <div className="mt-4 grid grid-cols-3 gap-3 text-xs">
                  <div>
                    <div className="text-slate-500">Followers</div>
                    <div className="mt-0.5 text-lg font-bold text-slate-900">
                      {formatCompactNumber(focusedSplit.tiktok.followers)}
                    </div>
                    <div className="text-[11px] text-emerald-600">
                      {focusedSplit.tiktok.isBaseline
                        ? 'Baseline'
                        : `${formatSignedNumber(focusedSplit.tiktok.followerGrowth)} (${formatSignedPercent(focusedSplit.tiktok.followerGrowthPct)})`}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Avg ER%</div>
                    <div className="mt-0.5 text-lg font-bold text-blue-700">
                      {formatPercent(focusedSplit.tiktok.avgEr)}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {formatCompactNumber(focusedSplit.tiktok.avgViews)} avg views
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Total Content</div>
                    <div className="mt-0.5 text-lg font-bold text-slate-900">
                      {focusedSplit.tiktok.totalContent}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {formatCompactNumber(focusedSplit.tiktok.avgLikes)} avg likes
                    </div>
                  </div>
                </div>
              </div>

              {/* Instagram Card */}
              <div className="rounded-xl border border-pink-200/80 bg-white p-4 shadow-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <PlatformBadge platform="instagram" />
                    <span className="text-xs text-slate-500">
                      {focusedSplit.instagram.username
                        ? `@${focusedSplit.instagram.username}`
                        : 'Not configured'}
                    </span>
                  </div>
                  {focusedSplit.instagram.avgEr > focusedSplit.tiktok.avgEr &&
                    focusedSplit.instagram.totalContent > 0 && (
                      <Badge variant="success">Higher ER%</Badge>
                    )}
                </div>

                {!focusedSplit.instagram.enabled &&
                focusedSplit.instagram.totalContent === 0 ? (
                  <p className="mt-4 text-xs text-slate-500">
                    Instagram sync is not enabled for this brand yet. Enable it in{' '}
                    <strong>Workspace &amp; Sync</strong> to compare TikTok vs Instagram side-by-side.
                  </p>
                ) : (
                  <div className="mt-4 grid grid-cols-3 gap-3 text-xs">
                    <div>
                      <div className="text-slate-500">Followers</div>
                      <div className="mt-0.5 text-lg font-bold text-slate-900">
                        {formatCompactNumber(focusedSplit.instagram.followers)}
                      </div>
                      <div className="text-[11px] text-emerald-600">
                        {focusedSplit.instagram.isBaseline
                          ? 'Baseline'
                          : `${formatSignedNumber(focusedSplit.instagram.followerGrowth)} (${formatSignedPercent(focusedSplit.instagram.followerGrowthPct)})`}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">Avg ER%</div>
                      <div className="mt-0.5 text-lg font-bold text-pink-700">
                        {formatPercent(focusedSplit.instagram.avgEr)}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {focusedSplit.instagram.avgViews > 0
                          ? `${formatCompactNumber(focusedSplit.instagram.avgViews)} reel views`
                          : `${formatCompactNumber(focusedSplit.instagram.avgLikes)} avg likes`}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">Total Content</div>
                      <div className="mt-0.5 text-lg font-bold text-slate-900">
                        {focusedSplit.instagram.totalContent}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {formatCompactNumber(focusedSplit.instagram.avgLikes)} avg likes
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Side-by-side Brand KPI Cards */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {data.brands.map((brand) => (
          <Card key={brand.brandId}>
            <CardContent className="p-5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <BrandAvatar
                    name={brand.brandName}
                    avatarUrl={brand.avatarUrl}
                    size="lg"
                  />
                  <div className="min-w-0">
                    <h3 className="truncate text-base font-semibold text-slate-900">
                      {brand.brandName}
                    </h3>
                    <p className="truncate text-xs text-slate-500">
                      TT @{brand.username}
                      {brand.instagramUsername
                        ? ` · IG @${brand.instagramUsername}`
                        : ''}
                    </p>
                  </div>
                </div>
                <Badge
                  variant={brand.followerGrowth >= 0 ? 'success' : 'danger'}
                >
                  {formatSignedPercent(brand.followerGrowthPct)}
                </Badge>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 text-xs">
                <div>
                  <div className="text-slate-500">Followers</div>
                  <div className="mt-0.5 text-base font-bold text-slate-900">
                    {formatCompactNumber(brand.followers)}
                  </div>
                  <div className="text-[11px] text-emerald-600">
                    {formatSignedNumber(brand.followerGrowth)} net
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Avg Video/Reel Views</div>
                  <div className="mt-0.5 text-base font-bold text-slate-900">
                    {formatCompactNumber(brand.avgViews)}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {brand.videoCount} posts ({brand.postingFrequencyPerWeek}/wk)
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Avg ER%</div>
                  <div className="mt-0.5 text-base font-bold text-blue-700">
                    {formatPercent(brand.avgEr)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Save / Share (TikTok)</div>
                  <div className="mt-0.5 text-sm font-semibold text-slate-800">
                    {filters.platform === 'instagram' ? (
                      <span className="text-slate-400">—</span>
                    ) : (
                      <>
                        {formatPercent(brand.avgSaveRate, 1)} /{' '}
                        {formatPercent(brand.avgShareRate, 1)}
                      </>
                    )}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Head-to-Head Comparison Bar Chart */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-blue-600" />
            Head-to-Head Brand Performance (Avg Views vs Avg ER%)
          </CardTitle>
          <CardDescription>
            Compare reach efficiency and audience engagement side-by-side
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={comparisonChartData}
                margin={{ top: 10, right: 20, left: 4, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} />
                <YAxis
                  yAxisId="views"
                  tick={{ fontSize: 12, fill: '#64748b' }}
                  tickFormatter={(v: number) => formatCompactNumber(v)}
                />
                <YAxis
                  yAxisId="er"
                  orientation="right"
                  tick={{ fontSize: 12, fill: '#64748b' }}
                  tickFormatter={(v: number) => `${v}%`}
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: '10px',
                    borderColor: '#e2e8f0',
                    fontSize: '12px',
                  }}
                  formatter={(value: number, name: string) =>
                    name === 'Avg Views'
                      ? [formatCompactNumber(Number(value)), name]
                      : [`${Number(value).toFixed(2)}%`, name]
                  }
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar
                  yAxisId="views"
                  dataKey="avgViews"
                  name="Avg Views"
                  fill="#2563eb"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={48}
                />
                <Bar
                  yAxisId="er"
                  dataKey="avgEr"
                  name="Avg ER%"
                  fill="#ec4899"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={48}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* Best Day to Post & Duration Performance */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-start justify-between space-y-0">
            <div>
              <CardTitle className="flex items-center gap-2">
                <CalendarDays className="h-4 w-4 text-emerald-600" />
                Best Day to Post
              </CardTitle>
              <CardDescription>
                Average video/reel views grouped by upload day (Mon–Sun)
              </CardDescription>
            </div>
            {bestDay && bestDay.videoCount > 0 && (
              <Badge variant="success">Best: {bestDay.dayName}</Badge>
            )}
          </CardHeader>
          <CardContent>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.aggregateDayOfWeek}
                  margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    dataKey="dayName"
                    tick={{ fontSize: 12, fill: '#475569' }}
                  />
                  <YAxis
                    tick={{ fontSize: 12, fill: '#64748b' }}
                    tickFormatter={(v: number) => formatCompactNumber(v)}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '10px',
                      borderColor: '#e2e8f0',
                      fontSize: '12px',
                    }}
                    formatter={(value: number, name: string) =>
                      name === 'Avg Views'
                        ? [formatCompactNumber(Number(value)), name]
                        : [value, name]
                    }
                  />
                  <Bar
                    dataKey="avgViews"
                    name="Avg Views"
                    fill="#0d9488"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={36}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-start justify-between space-y-0">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Clock3 className="h-4 w-4 text-violet-600" />
                Duration Performance (Videos &amp; Reels)
              </CardTitle>
              <CardDescription>
                Short (&lt;15s) vs Medium (15–60s) vs Long (&gt;60s)
              </CardDescription>
            </div>
            {bestDuration && bestDuration.videoCount > 0 && (
              <Badge variant="purple">Top: {bestDuration.label}</Badge>
            )}
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.aggregateDuration}
                  margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: '#475569' }}
                  />
                  <YAxis
                    tick={{ fontSize: 12, fill: '#64748b' }}
                    tickFormatter={(v: number) => formatCompactNumber(v)}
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
                  <Bar
                    dataKey="avgViews"
                    name="Avg Views"
                    fill="#7c3aed"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={52}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-center">
              {data.aggregateDuration.map((d) => (
                <div
                  key={d.bucket}
                  className="rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-2"
                >
                  <div className="text-[11px] font-medium text-slate-500">
                    {d.label}
                  </div>
                  <div className="mt-0.5 text-sm font-bold text-slate-900">
                    {formatCompactNumber(d.avgViews)}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {formatPercent(d.avgEr, 1)} ER · {d.videoCount} vids
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
