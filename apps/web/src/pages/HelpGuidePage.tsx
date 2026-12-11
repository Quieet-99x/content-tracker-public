import { useId, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Calculator,
  CheckCircle2,
  FileDown,
  Film,
  Filter,
  HelpCircle,
  LayoutDashboard,
  Megaphone,
  RefreshCw,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { getPerformanceTier } from '@tiktok-workspace/shared';
import type { WorkspaceTab } from '@/hooks/useGlobalFilters';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { cn } from '@/lib/utils';

interface HelpGuidePageProps {
  onNavigateTab: (tab: Exclude<WorkspaceTab, 'help'>) => void;
}

interface FaqItem {
  id: string;
  category: 'Rumus & Metrik' | 'Data & Sync' | 'Ads & Filter';
  question: string;
  answer: string;
}

const QUICK_START_STEPS = [
  {
    step: '01',
    title: 'Tambah Brand',
    description:
      'Masuk ke Workspace & Sync lalu klik Add Brand. Masukkan username TikTok (wajib) dan Instagram (opsional) beserta ID akun iklan jika ingin deteksi Ads otomatis.',
    targetTab: 'admin' as const,
    cta: 'Buka Workspace & Sync',
  },
  {
    step: '02',
    title: 'Jalankan Sync Data',
    description:
      'Klik Sync Now untuk menarik profil dan postingan terbaru lewat Apify, atau biarkan jadwal otomatis berjalan setiap 5 hari sekali.',
    targetTab: 'admin' as const,
    cta: 'Cek Status Sync',
  },
  {
    step: '03',
    title: 'Atur Filter Global',
    description:
      'Gunakan bar filter di bagian atas untuk memilih Platform (TikTok / Instagram), Traffic (Organic / Ads), Brand tertentu, dan Rentang Tanggal.',
    targetTab: 'overview' as const,
    cta: 'Lihat Overview',
  },
  {
    step: '04',
    title: 'Audit & Export Laporan',
    description:
      'Pantau konten Winning (≥ 1,5×) dan Bad (< 0,5×) di Content Explorer, bandingkan kompetitor di Brand Deep-Dive, lalu unduh laporan PDF atau CSV.',
    targetTab: 'content' as const,
    cta: 'Buka Content Explorer',
  },
];

const MODULE_GUIDES: Array<{
  tab: Exclude<WorkspaceTab, 'help'>;
  title: string;
  subtitle: string;
  icon: typeof LayoutDashboard;
  accentClass: string;
  highlights: string[];
}> = [
  {
    tab: 'overview',
    title: 'Executive Overview',
    subtitle: 'Ringkasan performa lintas brand & tren harian',
    icon: LayoutDashboard,
    accentClass: 'bg-blue-50 text-blue-600 ring-blue-200',
    highlights: [
      'Kartu KPI utama: Total Followers & Growth, Total Views, Rata-rata ER%, dan Total Post.',
      'Grafik tren performa harian serta ringkasan pertumbuhan profil per brand.',
      'Top Spotlight untuk langsung melihat konten terbaik pada periode filter aktif.',
    ],
  },
  {
    tab: 'content',
    title: 'Content Explorer',
    subtitle: 'Tabel lengkap semua konten, filter lanjutan, & audit PDF',
    icon: Film,
    accentClass: 'bg-emerald-50 text-emerald-600 ring-emerald-200',
    highlights: [
      'Cari berdasarkan caption atau hashtag, filter tipe konten (Video/Reel/Image/Carousel), durasi, dan Performance Tier.',
      'Tandai atau hapus label Ads/Iklan secara manual langsung di tiap baris konten.',
      'Export PDF Audit (Win vs Bad) lengkap dengan tombol klik "Go To Link" ke post asli, atau Export CSV.',
    ],
  },
  {
    tab: 'compare',
    title: 'Brand Deep-Dive',
    subtitle: 'Perbandingan head-to-head antar brand & platform',
    icon: BarChart3,
    accentClass: 'bg-violet-50 text-violet-600 ring-violet-200',
    highlights: [
      'Split TikTok vs Instagram per brand untuk melihat platform mana yang memberi ER% lebih tinggi.',
      'Grafik perbandingan Avg Views vs Avg ER% antar brand yang dipilih.',
      'Analisis Hari Upload Terbaik (Senin–Minggu) dan Kategori Durasi Video paling optimal.',
    ],
  },
  {
    tab: 'admin',
    title: 'Workspace & Sync',
    subtitle: 'Kelola daftar brand, jadwal sync, kuota Apify, & log',
    icon: Settings2,
    accentClass: 'bg-amber-50 text-amber-700 ring-amber-200',
    highlights: [
      'Tambah, edit, aktifkan/pause brand, serta atur interval sync (hari) dan jumlah post per sync.',
      'Pantau estimasi pemakaian item & biaya bulanan Apify sebelum menjalankan manual sync.',
      'Audit trail 50 riwayat sync terakhir (status sukses, gagal, dan jumlah item tersimpan).',
    ],
  },
];

const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'faq-date-change',
    category: 'Rumus & Metrik',
    question:
      'Kenapa status Outperformer (WIN) sebuah konten bisa berubah kalau rentang tanggal diubah?',
    answer:
      'Karena rata-rata baseline (Baseline Average) dihitung secara dinamis dari kumpulan konten yang masuk di rentang tanggal filter aktif. Saat periode diubah (misalnya dari 7 hari ke 30 hari), nilai rata-rata grup ikut menyesuaikan performa keseluruhan periode tersebut.',
  },
  {
    id: 'faq-viral-outlier',
    category: 'Rumus & Metrik',
    question:
      'Kenapa konten dengan views cukup tinggi kadang tetap berstatus Normal?',
    answer:
      'Baseline grup dihitung menggunakan rata-rata aritmetika (Mean). Jika dalam periode yang sama ada 1–2 konten yang sangat viral (ratusan ribu atau jutaan views), rata-rata grup akan terangkat sehingga batas 1,5× ikut naik. Gunakan angka Median Views di ringkasan laporan PDF sebagai pembanding tambahan.',
  },
  {
    id: 'faq-ads-bias',
    category: 'Ads & Filter',
    question:
      'Apakah konten Ads / Boosted akan merusak benchmark konten Organic?',
    answer:
      'Tidak. Sistem menerapkan Anti-Bias Benchmark yang memisahkan perhitungan rata-rata antara Organic (is_ad = 0) dan Ads (is_ad = 1). Lonjakan views dari iklan hanya dibandingkan terhadap sesama konten Ads di brand dan platform yang sama.',
  },
  {
    id: 'faq-baseline-growth',
    category: 'Data & Sync',
    question:
      'Kenapa pertumbuhan followers (Follower Growth) masih bertuliskan "Baseline"?',
    answer:
      'Label "Baseline" muncul saat sistem baru merekam 1 kali snapshot profil untuk brand tersebut di periode terpilih. Angka pertumbuhan (+ / -) dan persentase growth akan otomatis muncul setelah minimal 2 kali sync pada hari berbeda.',
  },
  {
    id: 'faq-ig-static',
    category: 'Rumus & Metrik',
    question:
      'Kenapa postingan Instagram Image / Carousel tidak punya angka Views dan Durasi?',
    answer:
      'Instagram tidak menyediakan metrik video views maupun durasi untuk postingan foto/carousel. Agar tetap dinilai adil, sistem memisahkan grup Instagram Static dan menghitung tier Winning Content-nya berdasarkan (Likes + Comments) dibandingkan rata-rata grup statis brand tersebut, serta menghitung ER% berdasarkan Followers.',
  },
  {
    id: 'faq-manual-ads',
    category: 'Ads & Filter',
    question:
      'Bagaimana cara menandai atau menghapus label Ads pada sebuah postingan?',
    answer:
      'Ada 2 cara: (1) Otomatis saat sync dengan mengisi TikTok Advertiser IDs atau Meta Ad Account IDs pada pengaturan brand di Workspace & Sync; atau (2) Manual langsung di halaman Content Explorer dengan mengklik tombol toggle label Ads pada kolom baris konten yang diinginkan.',
  },
  {
    id: 'faq-pdf-fallback',
    category: 'Rumus & Metrik',
    question:
      'Apa yang terjadi di laporan PDF Audit jika tidak ada konten yang mencapai ≥ 1,5×?',
    answer:
      'Jika filter yang dipilih terlalu sempit sehingga menghasilkan 0 Outperformer, laporan PDF Audit Content Explorer tidak akan menampilkan tabel kosong. Sistem otomatis menampilkan Fallback Top 3 konten dengan ER% tertinggi beserta keterangan eksplisit bahwa belum ada konten ≥ 1,5× pada filter tersebut.',
  },
  {
    id: 'faq-sync-cycle',
    category: 'Data & Sync',
    question:
      'Seberapa sering data disinkronkan dan bagaimana pengaruhnya ke kuota Apify?',
    answer:
      'Secara default setiap brand aktif disinkronkan otomatis setiap 5 hari (dapat diatur per brand di Workspace & Sync). Anda juga bisa menjalankan Sync Now secara manual untuk TikTok saja, Instagram saja, atau keduanya. Estimasi jumlah item dan biaya USD ditampilkan di modal konfirmasi sebelum sync dimulai.',
  },
];

const QUICK_JUMP_SECTIONS = [
  { id: 'mulai-cepat', label: 'Mulai Cepat' },
  { id: 'panduan-menu', label: 'Panduan Menu' },
  { id: 'rumus-winning', label: 'Rumus Winning Content' },
  { id: 'filter-export', label: 'Filter, Ads & Export' },
  { id: 'faq-bantuan', label: 'FAQ' },
];

export function HelpGuidePage({ onNavigateTab }: HelpGuidePageProps) {
  const faqAccordionRef = useRef<HTMLDivElement>(null);
  const [faqQuery, setFaqQuery] = useState('');
  const [allExpanded, setAllExpanded] = useState(false);

  // Interactive Winning Content Quick Simulator state
  const [simType, setSimType] = useState<'video' | 'ig_static'>('video');
  const [simBaseline, setSimBaseline] = useState('10000');
  const [simMetric, setSimMetric] = useState('16500');

  const searchInputId = useId();
  const baselineInputId = useId();
  const metricInputId = useId();

  const filteredFaqs = useMemo(() => {
    const q = faqQuery.trim().toLowerCase();
    if (!q) return FAQ_ITEMS;
    return FAQ_ITEMS.filter(
      (item) =>
        item.question.toLowerCase().includes(q) ||
        item.answer.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q),
    );
  }, [faqQuery]);

  const simResult = useMemo(() => {
    const baseline = Number(simBaseline);
    const metric = Number(simMetric);
    const safeBaseline = Number.isFinite(baseline) && baseline > 0 ? baseline : 0;
    const safeMetric = Number.isFinite(metric) && metric >= 0 ? metric : 0;
    const tier = getPerformanceTier(safeMetric, safeBaseline);
    const ratio = safeBaseline > 0 ? safeMetric / safeBaseline : null;
    return {
      tier,
      ratio,
      winThreshold: safeBaseline > 0 ? Math.ceil(safeBaseline * 1.5) : 0,
      badThreshold: safeBaseline > 0 ? Math.floor(safeBaseline * 0.5) : 0,
    };
  }, [simBaseline, simMetric]);

  const handleToggleAllFaq = () => {
    const container = faqAccordionRef.current;
    if (!container) return;
    const nextOpen = !allExpanded;
    const detailsList = container.querySelectorAll<HTMLDetailsElement>('details');
    detailsList.forEach((el) => {
      el.open = nextOpen;
    });
    setAllExpanded(nextOpen);
  };

  const syncExpandedState = () => {
    const container = faqAccordionRef.current;
    if (!container) return;
    const detailsList = Array.from(
      container.querySelectorAll<HTMLDetailsElement>('details'),
    );
    if (detailsList.length === 0) {
      setAllExpanded(false);
      return;
    }
    setAllExpanded(detailsList.every((el) => el.open));
  };

  const handleSwitchSimType = (nextType: 'video' | 'ig_static') => {
    setSimType(nextType);
    if (nextType === 'video') {
      setSimBaseline('10000');
      setSimMetric('16500');
    } else {
      setSimBaseline('400');
      setSimMetric('680');
    }
  };

  return (
    <div className="space-y-8 pb-8">
      {/* Hero Banner */}
      <section
        aria-labelledby="help-hero-heading"
        className="relative overflow-hidden rounded-2xl bg-slate-950 p-6 text-white shadow-md sm:p-8"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-gradient-to-r from-emerald-500 via-blue-500 to-rose-500"
        />
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl space-y-2.5">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-300">
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              Panduan Penggunaan &amp; Metodologi
            </div>
            <h3
              id="help-hero-heading"
              className="text-xl font-bold tracking-tight text-white sm:text-2xl"
            >
              Cara Pakai Brand Social Pulse &amp; Rumus Winning Content
            </h3>
            <p className="text-sm leading-relaxed text-slate-300">
              Pusat informasi lengkap untuk membantu tim memahami alur kerja
              aplikasi, fungsi setiap menu, pemisahan data Organic vs Ads,
              hingga rumus perhitungan <strong>Outperformer (WIN)</strong>.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <Button
              type="button"
              variant="primary"
              onClick={() => onNavigateTab('admin')}
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Kelola Brand &amp; Sync
            </Button>
            <Button
              type="button"
              variant="outline"
              className="border-slate-700 bg-slate-900 text-slate-100 hover:bg-slate-800 hover:text-white"
              onClick={() => onNavigateTab('content')}
            >
              <TrendingUp className="h-4 w-4" aria-hidden="true" />
              Cek Winning Content
            </Button>
          </div>
        </div>

        {/* Quick-Jump Section Links */}
        <nav
          aria-label="Navigasi cepat panduan"
          className="mt-6 flex flex-wrap gap-2 border-t border-slate-800/80 pt-4"
        >
          {QUICK_JUMP_SECTIONS.map((sec) => (
            <a
              key={sec.id}
              href={`#${sec.id}`}
              className="rounded-lg bg-slate-900/90 px-3 py-1.5 text-xs font-medium text-slate-300 ring-1 ring-inset ring-slate-800 transition-colors hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
            >
              {sec.label}
            </a>
          ))}
        </nav>
      </section>

      {/* Section 1: Mulai Cepat (4 Langkah) */}
      <section id="mulai-cepat" aria-labelledby="mulai-cepat-heading" className="scroll-mt-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-900 text-xs font-bold text-white">
            1
          </span>
          <div>
            <h3 id="mulai-cepat-heading" className="text-lg font-bold text-slate-900">
              Alur Mulai Cepat (4 Langkah)
            </h3>
            <p className="text-xs text-slate-500">
              Langkah dasar dari menambahkan akun brand sampai mengunduh laporan
              performa.
            </p>
          </div>
        </div>

        <ol className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {QUICK_START_STEPS.map((item) => (
            <li key={item.step} className="flex">
              <Card className="flex w-full flex-col justify-between transition-shadow hover:shadow-md">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <Badge variant="info">Langkah {item.step}</Badge>
                  </div>
                  <CardTitle className="pt-2 text-base">{item.title}</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-1 flex-col justify-between gap-4 pt-0">
                  <p className="text-xs leading-relaxed text-slate-600">
                    {item.description}
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigateTab(item.targetTab)}
                    className="inline-flex w-fit items-center gap-1.5 text-xs font-semibold text-blue-600 transition-colors hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                  >
                    {item.cta}
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </CardContent>
              </Card>
            </li>
          ))}
        </ol>
      </section>

      {/* Section 2: Panduan Tiap Menu */}
      <section id="panduan-menu" aria-labelledby="panduan-menu-heading" className="scroll-mt-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-900 text-xs font-bold text-white">
            2
          </span>
          <div>
            <h3 id="panduan-menu-heading" className="text-lg font-bold text-slate-900">
              Fungsi Setiap Menu di Sidebar
            </h3>
            <p className="text-xs text-slate-500">
              Kenali kegunaan tiap halaman agar analisis konten lebih cepat dan
              tepat sasaran.
            </p>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {MODULE_GUIDES.map((mod) => {
            const Icon = mod.icon;
            return (
              <Card key={mod.tab} className="flex flex-col justify-between">
                <CardHeader>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div
                        className={cn(
                          'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset',
                          mod.accentClass,
                        )}
                      >
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div>
                        <CardTitle>{mod.title}</CardTitle>
                        <CardDescription>{mod.subtitle}</CardDescription>
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => onNavigateTab(mod.tab)}
                    >
                      Buka
                    </Button>
                  </div>
                </CardHeader>
                <CardContent>
                  <ul className="space-y-2 text-xs leading-relaxed text-slate-600">
                    {mod.highlights.map((text) => (
                      <li key={text} className="flex items-start gap-2">
                        <CheckCircle2
                          className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600"
                          aria-hidden="true"
                        />
                        <span>{text}</span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Section 3: Rumus Winning Content & Metrik */}
      <section id="rumus-winning" aria-labelledby="rumus-winning-heading" className="scroll-mt-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-900 text-xs font-bold text-white">
            3
          </span>
          <div>
            <h3 id="rumus-winning-heading" className="text-lg font-bold text-slate-900">
              Rumus Winning Content (Outperformer) &amp; Metrik
            </h3>
            <p className="text-xs text-slate-500">
              Cara sistem menentukan status WIN, Normal, dan BAD secara objektif
              dengan Anti-Bias Benchmark.
            </p>
          </div>
        </div>

        {/* Formula + Tier Scale Card */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              Klasifikasi Performance Tier
            </CardTitle>
            <CardDescription>
              Setiap konten dibandingkan dengan rata-rata performa grup brand-nya
              sendiri pada periode filter aktif:
              <code className="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-800">
                Performance Ratio = Nilai Metrik Konten ÷ Baseline Average
              </code>
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {/* 3 Tier Cards */}
            <div className="grid gap-3 md:grid-cols-3">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
                <Badge variant="success">WIN · Outperformer</Badge>
                <div className="mt-2 text-base font-bold text-slate-900">
                  &ge; 1,5&times; Baseline Avg
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Performa <strong>150% atau lebih</strong> dari rata-rata grup.
                  Prioritas utama untuk direplikasi pola hook, topik, dan
                  formatnya.
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <Badge variant="default">Normal</Badge>
                <div className="mt-2 text-base font-bold text-slate-900">
                  0,5&times; s/d &lt; 1,5&times; Avg
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Berada di kisaran standar brand (50%–149% dari rata-rata).
                  Juga menjadi status default jika rata-rata baseline masih &le;
                  0.
                </p>
              </div>
              <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-4">
                <Badge variant="danger">BAD · Underperformer</Badge>
                <div className="mt-2 text-base font-bold text-slate-900">
                  &lt; 0,5&times; Baseline Avg
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  Performa <strong>di bawah 50%</strong> rata-rata grup. Cocok
                  dijadikan bahan evaluasi hook 3 detik pertama, visual, atau
                  angle konten.
                </p>
              </div>
            </div>

            {/* Visual Scale Bar */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Skala Visual Terhadap Rata-Rata Brand (1,0&times;)
              </div>
              <div className="grid grid-cols-12 overflow-hidden rounded-lg border border-slate-200 text-center text-xs font-semibold">
                <div className="col-span-3 bg-rose-100 py-2 text-rose-700">
                  BAD (&lt; 0,5&times;)
                </div>
                <div className="col-span-5 border-x border-slate-300 bg-slate-100 py-2 text-slate-700">
                  NORMAL (0,5&times; – 1,49&times;)
                </div>
                <div className="col-span-4 bg-emerald-100 py-2 text-emerald-700">
                  WIN (&ge; 1,5&times;)
                </div>
              </div>
              <div className="mt-1.5 grid grid-cols-12 text-[11px] font-medium text-slate-500">
                <div className="col-span-3 text-right pr-1 text-rose-600">
                  0,5&times; (50%)
                </div>
                <div className="col-span-5 text-center text-blue-600">
                  ▲ 1,0&times; Rata-Rata Grup
                </div>
                <div className="col-span-4 text-left pl-1 text-emerald-700">
                  1,5&times; (150%)
                </div>
              </div>
            </div>

            {/* Anti-Bias Table */}
            <div>
              <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-900">
                <ShieldCheck
                  className="h-4 w-4 text-blue-600"
                  aria-hidden="true"
                />
                Anti-Bias Grouping (Pemisahan Benchmark)
              </div>
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <caption className="sr-only">
                    Pengelompokan Anti-Bias dan metrik baseline per platform dan
                    format konten
                  </caption>
                  <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                    <tr>
                      <th scope="col" className="px-4 py-2.5">
                        Platform &amp; Format
                      </th>
                      <th scope="col" className="px-4 py-2.5">
                        Grup Baseline
                      </th>
                      <th scope="col" className="px-4 py-2.5">
                        Metrik yang Dibandingkan
                      </th>
                      <th scope="col" className="px-4 py-2.5">
                        Tujuan
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white text-slate-700">
                    <tr>
                      <td className="px-4 py-2.5 font-semibold text-slate-900">
                        TikTok Video
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px]">
                        Brand + TikTok + Organic/Ads
                      </td>
                      <td className="px-4 py-2.5">
                        <strong>Views</strong> vs Rata-rata Views
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">
                        Mengukur daya distribusi video organik vs iklan secara
                        terpisah.
                      </td>
                    </tr>
                    <tr>
                      <td className="px-4 py-2.5 font-semibold text-slate-900">
                        Instagram Reels / Video
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px]">
                        Brand + Instagram + Organic/Ads
                      </td>
                      <td className="px-4 py-2.5">
                        <strong>Views</strong> vs Rata-rata Views
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">
                        Reels/Video memiliki metrik tayangan (plays/views).
                      </td>
                    </tr>
                    <tr>
                      <td className="px-4 py-2.5 font-semibold text-slate-900">
                        Instagram Static (Image &amp; Carousel)
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[11px]">
                        Brand + IG Static + Organic/Ads
                      </td>
                      <td className="px-4 py-2.5">
                        <strong>Likes + Comments</strong> vs Rata-rata
                      </td>
                      <td className="px-4 py-2.5 text-slate-600">
                        Post foto/carousel tidak punya views sehingga dinilai
                        adil lewat interaksi.
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Interactive Simulator + Supporting Metrics */}
        <div className="grid gap-4 lg:grid-cols-12">
          {/* Interactive Quick Simulator */}
          <Card className="lg:col-span-5 border-blue-200/80 bg-gradient-to-br from-white to-blue-50/40">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Calculator
                  className="h-4 w-4 text-blue-600"
                  aria-hidden="true"
                />
                Simulasi Hitung Cepat
              </CardTitle>
              <CardDescription>
                Coba masukkan rata-rata grup dan angka konten untuk melihat
                hasil status tier secara instan.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div
                role="group"
                aria-label="Pilih tipe simulasi konten"
                className="inline-flex w-full rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs font-medium"
              >
                <button
                  type="button"
                  aria-pressed={simType === 'video'}
                  onClick={() => handleSwitchSimType('video')}
                  className={cn(
                    'flex-1 rounded-md px-3 py-1.5 transition-colors',
                    simType === 'video'
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900',
                  )}
                >
                  TikTok / IG Reels (Views)
                </button>
                <button
                  type="button"
                  aria-pressed={simType === 'ig_static'}
                  onClick={() => handleSwitchSimType('ig_static')}
                  className={cn(
                    'flex-1 rounded-md px-3 py-1.5 transition-colors',
                    simType === 'ig_static'
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900',
                  )}
                >
                  IG Static (Likes+Comm)
                </button>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor={baselineInputId}
                    className="mb-1 block text-xs font-medium text-slate-700"
                  >
                    Rata-Rata Grup ({simType === 'video' ? 'Views' : 'Interaksi'})
                  </label>
                  <input
                    id={baselineInputId}
                    type="number"
                    min={0}
                    value={simBaseline}
                    onChange={(e) => setSimBaseline(e.target.value)}
                    className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
                <div>
                  <label
                    htmlFor={metricInputId}
                    className="mb-1 block text-xs font-medium text-slate-700"
                  >
                    Angka Konten Ini
                  </label>
                  <input
                    id={metricInputId}
                    type="number"
                    min={0}
                    value={simMetric}
                    onChange={(e) => setSimMetric(e.target.value)}
                    className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
              </div>

              <div
                aria-live="polite"
                className="rounded-xl border border-slate-200 bg-white p-3.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
                      Hasil Klasifikasi
                    </div>
                    <div className="mt-1 flex items-center gap-2">
                      {simResult.tier === 'outperformer' && (
                        <Badge variant="success">WIN · Outperformer</Badge>
                      )}
                      {simResult.tier === 'normal' && (
                        <Badge variant="default">Normal</Badge>
                      )}
                      {simResult.tier === 'underperformer' && (
                        <Badge variant="danger">BAD · Underperformer</Badge>
                      )}
                      <span className="text-sm font-bold text-slate-900">
                        {simResult.ratio !== null
                          ? `${simResult.ratio.toFixed(2)}×`
                          : '—'}
                      </span>
                    </div>
                  </div>
                </div>
                {simResult.winThreshold > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 border-t border-slate-100 pt-2 text-[11px] text-slate-500">
                    <span>
                      Target WIN:{' '}
                      <strong className="text-emerald-700">
                        &ge; {simResult.winThreshold.toLocaleString('id-ID')}
                      </strong>
                    </span>
                    <span>
                      Batas BAD:{' '}
                      <strong className="text-rose-600">
                        &lt; {simResult.badThreshold.toLocaleString('id-ID')}
                      </strong>
                    </span>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Supporting Metrics */}
          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle>Metrik Pendukung di Dashboard</CardTitle>
              <CardDescription>
                Selain rasio views/interaksi, gunakan metrik berikut untuk
                menilai kualitas respons audiens.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="text-xs font-bold text-slate-900">
                  Engagement Rate (ER% by Views)
                </div>
                <code className="mt-1.5 block rounded bg-white px-2 py-1 font-mono text-[11px] text-slate-800 ring-1 ring-slate-200">
                  ((Likes + Comments + Shares + Saves) / Views) &times; 100%
                </code>
                <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600">
                  Berlaku untuk TikTok &amp; Instagram Video/Reels (saat Views
                  &gt; 0).
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="text-xs font-bold text-slate-900">
                  ER% by Followers (IG Static)
                </div>
                <code className="mt-1.5 block rounded bg-white px-2 py-1 font-mono text-[11px] text-slate-800 ring-1 ring-slate-200">
                  ((Likes + Comments) / Followers) &times; 100%
                </code>
                <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600">
                  Dipakai untuk Instagram Image/Carousel atau saat Views = 0.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="text-xs font-bold text-slate-900">
                  Save Rate &amp; Share Rate
                </div>
                <code className="mt-1.5 block rounded bg-white px-2 py-1 font-mono text-[11px] text-slate-800 ring-1 ring-slate-200">
                  Save = (Saves/Views)&times;100% · Share = (Shares/Views)&times;100%
                </code>
                <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600">
                  Save tinggi = konten edukatif/bernilai simpan; Share tinggi =
                  potensi viral organik.
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="text-xs font-bold text-slate-900">
                  Kategori Durasi Video
                </div>
                <code className="mt-1.5 block rounded bg-white px-2 py-1 font-mono text-[11px] text-slate-800 ring-1 ring-slate-200">
                  Short: &lt;15s · Medium: 15–60s · Long: &gt;60s
                </code>
                <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600">
                  Khusus format Video &amp; Reels (postingan statis 0 detik
                  dikecualikan).
                </p>
              </div>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Section 4: Filter Global, Deteksi Ads & Export Laporan */}
      <section id="filter-export" aria-labelledby="filter-export-heading" className="scroll-mt-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-900 text-xs font-bold text-white">
            4
          </span>
          <div>
            <h3 id="filter-export-heading" className="text-lg font-bold text-slate-900">
              Filter Global, Label Ads &amp; Export Laporan
            </h3>
            <p className="text-xs text-slate-500">
              Tips memanfaatkan filter traffic serta perbedaan 2 jenis ekspor
              PDF di aplikasi.
            </p>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <Filter className="h-4 w-4 text-blue-600" aria-hidden="true" />
                Filter Global Bar Atas
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs leading-relaxed text-slate-600">
              <p>
                Filter di bar atas bersifat <strong>sinkron ke URL</strong> dan
                berlaku serentak untuk Executive Overview, Content Explorer, dan
                Brand Deep-Dive.
              </p>
              <p>
                Anda bisa memfilter berdasarkan <strong>Platform</strong>,{' '}
                <strong>Traffic (All / Organic / Ads)</strong>,{' '}
                <strong>Brand</strong> (satu atau beberapa), serta{' '}
                <strong>Preset / Custom Tanggal</strong>.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <Megaphone
                  className="h-4 w-4 text-amber-600"
                  aria-hidden="true"
                />
                Deteksi &amp; Label Ads
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs leading-relaxed text-slate-600">
              <p>
                Konten iklan (TikTok Spark Ads / Meta UEP) bisa terdeteksi{' '}
                <strong>otomatis</strong> bila Advertiser ID / Meta Ad Account
                ID diisi di pengaturan brand.
              </p>
              <p>
                Anda juga dapat <strong>toggle manual</strong> status Ads per
                postingan di tabel Content Explorer—baseline Organic &amp; Ads
                langsung dihitung ulang secara terpisah.
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <FileDown
                  className="h-4 w-4 text-emerald-600"
                  aria-hidden="true"
                />
                2 Jenis Export PDF &amp; CSV
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs leading-relaxed text-slate-600">
              <p>
                <strong>PDF Executive Snapshot</strong> (di Filter Bar atas):
                berisi KPI ringkasan, growth followers, komparasi brand, dan top
                spotlight untuk presentasi manajemen.
              </p>
              <p>
                <strong>PDF Content Audit — Win vs Bad</strong> (di Content
                Explorer): menampilkan Top 5 Winning vs Bottom 5 Bad beserta
                tombol klik <strong>Go To Link</strong> langsung ke post asli,
                plus opsi <strong>Export CSV</strong> untuk olah data di Excel.
              </p>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Section 5: FAQ (Accessible Native <details> Accordion) */}
      <section id="faq-bantuan" aria-labelledby="faq-heading" className="scroll-mt-6 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-900 text-xs font-bold text-white">
              5
            </span>
            <div>
              <h3 id="faq-heading" className="text-lg font-bold text-slate-900">
                Pertanyaan yang Sering Diajukan (FAQ)
              </h3>
              <p className="text-xs text-slate-500">
                Klik pertanyaan untuk membuka penjelasan. Teks di dalam FAQ juga
                tetap dapat dicari langsung lewat Ctrl+F browser.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <label htmlFor={searchInputId} className="sr-only">
                Cari pertanyaan di FAQ
              </label>
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                id={searchInputId}
                type="search"
                value={faqQuery}
                onChange={(e) => setFaqQuery(e.target.value)}
                placeholder="Cari topik FAQ..."
                className="h-8 w-48 rounded-lg border border-slate-200 bg-white pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 sm:w-56"
              />
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-expanded={allExpanded}
              onClick={handleToggleAllFaq}
              disabled={filteredFaqs.length === 0}
            >
              {allExpanded ? 'Tutup Semua' : 'Buka Semua'}
            </Button>
          </div>
        </div>

        {filteredFaqs.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center gap-2 py-8 text-center">
              <HelpCircle
                className="h-7 w-7 text-slate-300"
                aria-hidden="true"
              />
              <p className="text-sm font-medium text-slate-700">
                Tidak ada FAQ yang cocok dengan &ldquo;{faqQuery}&rdquo;
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setFaqQuery('')}
              >
                Reset Pencarian
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div
            ref={faqAccordionRef}
            className="help-accordion space-y-2.5"
          >
            {filteredFaqs.map((item, idx) => (
              <details
                key={item.id}
                open={idx === 0 && faqQuery.trim() === ''}
                onToggle={syncExpandedState}
                className="rounded-xl border border-slate-200/90 bg-white shadow-xs transition-colors open:border-blue-200 open:shadow-sm"
              >
                <summary className="flex items-center gap-2.5 rounded-xl px-4 py-3.5 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500">
                  <span className="flex-1">{item.question}</span>
                  <Badge
                    variant={
                      item.category === 'Rumus & Metrik'
                        ? 'info'
                        : item.category === 'Ads & Filter'
                          ? 'warning'
                          : 'default'
                    }
                    className="hidden shrink-0 sm:inline-flex"
                  >
                    {item.category}
                  </Badge>
                </summary>
                <div className="border-t border-slate-100 px-4 pb-4 pt-3 text-xs leading-relaxed text-slate-600 sm:pl-10">
                  {item.answer}
                </div>
              </details>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
