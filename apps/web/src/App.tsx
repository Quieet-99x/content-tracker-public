import { useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Film,
  HelpCircle,
  LayoutDashboard,
  Menu,
  Settings2,
  X,
} from 'lucide-react';
import { GlobalFilterBar } from '@/components/GlobalFilterBar';
import { useBrands } from '@/hooks/useApiQueries';
import {
  useGlobalFilters,
  type WorkspaceTab,
} from '@/hooks/useGlobalFilters';
import {
  fetchBrandCompare,
  fetchOverview,
  fetchVideos,
} from '@/lib/api-client';
import { cn } from '@/lib/utils';
import { BrandDeepDivePage } from '@/pages/BrandDeepDivePage';
import { ContentExplorerPage } from '@/pages/ContentExplorerPage';
import { HelpGuidePage } from '@/pages/HelpGuidePage';
import { OverviewPage } from '@/pages/OverviewPage';
import { WorkspaceAdminPage } from '@/pages/WorkspaceAdminPage';

const NAV_ITEMS: Array<{
  id: WorkspaceTab;
  label: string;
  subtitle: string;
  icon: typeof LayoutDashboard;
}> = [
  {
    id: 'overview',
    label: 'Executive Overview',
    subtitle: 'KPIs, growth & top spotlight',
    icon: LayoutDashboard,
  },
  {
    id: 'content',
    label: 'Content Explorer',
    subtitle: 'Full table, filters & CSV',
    icon: Film,
  },
  {
    id: 'compare',
    label: 'Brand Deep-Dive',
    subtitle: 'Head-to-head & cross-platform',
    icon: BarChart3,
  },
  {
    id: 'admin',
    label: 'Workspace & Sync',
    subtitle: 'Brands, quota & Apify logs',
    icon: Settings2,
  },
];

const HELP_NAV_ITEM = {
  id: 'help' as const,
  label: 'Bantuan & Cara Pakai',
  subtitle: 'Panduan penggunaan, rumus Winning Content & FAQ',
  icon: HelpCircle,
};

export function App() {
  const filters = useGlobalFilters();
  const { data: brands = [] } = useBrands();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [toast, setToast] = useState<{
    message: string;
    tone: 'success' | 'error';
  } | null>(null);

  const showToast = (message: string, tone: 'success' | 'error' = 'success') => {
    setToast({ message, tone });
    window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4500);
  };

  const queryFilters = useMemo(
    () => ({
      brandIds: filters.brandIds,
      platform: filters.platform,
      adFilter: filters.adFilter,
      from: filters.from,
      to: filters.to,
    }),
    [
      filters.brandIds,
      filters.platform,
      filters.adFilter,
      filters.from,
      filters.to,
    ],
  );

  const lastSyncedAt = useMemo(() => {
    const timestamps: string[] = [];
    for (const b of brands) {
      if (filters.platform !== 'instagram' && b.last_synced_at) {
        timestamps.push(b.last_synced_at);
      }
      if (filters.platform !== 'tiktok' && b.instagram_last_synced_at) {
        timestamps.push(b.instagram_last_synced_at);
      }
    }
    return timestamps.sort().pop() ?? null;
  }, [brands, filters.platform]);

  const activeNav =
    filters.tab === 'help'
      ? HELP_NAV_ITEM
      : (NAV_ITEMS.find((n) => n.id === filters.tab) ?? NAV_ITEMS[0]);

  const handleSelectTab = (tab: WorkspaceTab) => {
    filters.setTab(tab);
    setMobileNavOpen(false);
  };

  const handleExportPdf = async () => {
    setExportingPdf(true);
    try {
      const [overview, compare, videosRes, pdfModule] = await Promise.all([
        fetchOverview(queryFilters, 'er'),
        fetchBrandCompare(queryFilters),
        fetchVideos(queryFilters, {
          contentType: 'all',
          sortBy: 'er',
          order: 'desc',
          duration: 'all',
          tier: 'all',
          search: '',
          page: 1,
          limit: 10,
        }),
        import('@/lib/pdf-export'),
      ]);

      const filename = pdfModule.generateOverviewSnapshotPdf({
        filters: queryFilters,
        brands,
        overview,
        compare,
        topVideos: videosRes.items,
      });
      showToast(`PDF snapshot downloaded: ${filename}`, 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to generate PDF snapshot',
        'error',
      );
    } finally {
      setExportingPdf(false);
    }
  };

  const igCount = brands.filter(
    (b) => b.instagram_enabled === 1 && Boolean(b.instagram_username),
  ).length;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 lg:flex">
      {/* Mobile Header */}
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-950 px-4 py-3 text-white lg:hidden">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600">
            <Activity className="h-4 w-4 text-white" />
          </div>
          <div>
            <div className="text-sm font-bold leading-tight">
              Brand Social Pulse
            </div>
            <div className="text-[11px] text-slate-400">{activeNav.label}</div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileNavOpen((o) => !o)}
          className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800"
          aria-label="Toggle Menu"
        >
          {mobileNavOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Sidebar Navigation (Frozen on Scroll) */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 h-screen w-64 shrink-0 bg-slate-950 text-slate-200 transition-transform lg:sticky lg:top-0 lg:translate-x-0',
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex h-full flex-col overflow-hidden">
          <div className="flex shrink-0 items-center gap-3 border-b border-slate-800/80 px-5 py-5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 via-indigo-600 to-pink-600 shadow-md">
              <Activity className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="text-sm font-bold tracking-tight text-white">
                Brand Social Pulse
              </h1>
              <p className="text-[11px] text-slate-400">
                TikTok + Instagram Hub
              </p>
            </div>
          </div>

          <nav aria-label="Menu utama" className="flex-1 space-y-1 overflow-y-auto p-3">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = filters.tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectTab(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400',
                    isActive
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-300 hover:bg-slate-900 hover:text-white',
                  )}
                >
                  <Icon
                    className={cn(
                      'h-4 w-4 shrink-0',
                      isActive ? 'text-white' : 'text-slate-400',
                    )}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">
                      {item.label}
                    </div>
                    <div
                      className={cn(
                        'truncate text-[11px]',
                        isActive ? 'text-blue-100' : 'text-slate-500',
                      )}
                    >
                      {item.subtitle}
                    </div>
                  </div>
                </button>
              );
            })}
          </nav>

          {/* Bottom Sidebar Help / Guide Entry */}
          <div className="shrink-0 border-t border-slate-800/80 p-3">
            <button
              type="button"
              onClick={() => handleSelectTab('help')}
              aria-current={filters.tab === 'help' ? 'page' : undefined}
              className={cn(
                'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400',
                filters.tab === 'help'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-slate-900/70 text-slate-200 ring-1 ring-inset ring-slate-800/90 hover:bg-slate-900 hover:text-white',
              )}
            >
              <HelpCircle
                className={cn(
                  'h-4 w-4 shrink-0',
                  filters.tab === 'help' ? 'text-white' : 'text-emerald-400',
                )}
                aria-hidden="true"
              />
              <div className="min-w-0">
                <div className="truncate text-sm font-medium">
                  Bantuan &amp; Cara Pakai
                </div>
                <div
                  className={cn(
                    'truncate text-[11px]',
                    filters.tab === 'help' ? 'text-blue-100' : 'text-slate-400',
                  )}
                >
                  Panduan, rumus &amp; FAQ
                </div>
              </div>
            </button>
          </div>

          <div className="shrink-0 border-t border-slate-800/80 p-4 text-[11px] text-slate-400">
            <div className="flex items-center justify-between">
              <span>TikTok Brands</span>
              <span className="font-semibold text-white">{brands.length}</span>
            </div>
            <div className="mt-1 flex items-center justify-between">
              <span>Instagram Linked</span>
              <span className="font-semibold text-pink-400">{igCount}</span>
            </div>
            <div className="mt-1 flex items-center justify-between">
              <span>Sync Cycle</span>
              <span className="font-semibold text-emerald-400">Every 5 Days</span>
            </div>
            <div className="mt-2 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[10px] text-slate-400">
              100% Cloudflare · D1 + Workers + Apify
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile backdrop */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-950/40 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {filters.tab !== 'admin' && filters.tab !== 'help' && (
          <GlobalFilterBar
            brands={brands}
            selectedBrandIds={filters.brandIds}
            platform={filters.platform}
            adFilter={filters.adFilter}
            preset={filters.preset}
            from={filters.from}
            to={filters.to}
            lastSyncedAt={lastSyncedAt}
            onToggleBrand={filters.toggleBrandId}
            onSetBrandIds={filters.setBrandIds}
            onSetPlatform={filters.setPlatform}
            onSetAdFilter={filters.setAdFilter}
            onSetPreset={filters.setPreset}
            onSetCustomRange={filters.setCustomRange}
            onReset={filters.resetFilters}
            onExportPdf={handleExportPdf}
            exportingPdf={exportingPdf}
          />
        )}

        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 lg:px-8">
          <div className="mb-6">
            <h2 className="text-xl font-bold tracking-tight text-slate-900">
              {activeNav.label}
            </h2>
            <p className="text-sm text-slate-500">{activeNav.subtitle}</p>
          </div>

          {filters.tab === 'overview' && (
            <OverviewPage
              filters={queryFilters}
              onNavigateAdmin={() => filters.setTab('admin')}
            />
          )}
          {filters.tab === 'content' && (
            <ContentExplorerPage
              filters={queryFilters}
              brands={brands}
              onNotify={showToast}
            />
          )}
          {filters.tab === 'compare' && (
            <BrandDeepDivePage filters={queryFilters} />
          )}
          {filters.tab === 'admin' && (
            <WorkspaceAdminPage onNotify={showToast} />
          )}
          {filters.tab === 'help' && (
            <HelpGuidePage onNavigateTab={handleSelectTab} />
          )}
        </main>
      </div>

      {/* Toast Notification */}
      {toast && (
        <div
          className={cn(
            'fixed bottom-5 right-5 z-50 max-w-md rounded-xl px-4 py-3 text-sm font-medium text-white shadow-lg',
            toast.tone === 'error' ? 'bg-rose-600' : 'bg-slate-900',
          )}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
export default App;
