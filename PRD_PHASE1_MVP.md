Siap bro! Di bawah ini **PRD Tahap 1 (MVP)** yang sudah disusun *engineering-ready* dan *agent-friendly*—kamu bisa langsung copy-paste dokumen ini ke **Antigravity** (misal simpan sebagai `PRD_PHASE1_MVP.md` di root project) supaya agent langsung paham arsitektur, skema DB D1, kontrak API, rumus metrik, sampai UI filternya tanpa banyak tanya.

---

# PRD — Multi-Brand TikTok Analytics Workspace (Phase 1: MVP)

## 1. Product Overview & Objectives
Membangun **Web Dashboard Analytics Multi-Brand TikTok** berbasis ekosistem **100% Cloudflare** untuk kebutuhan *reporting* dan evaluasi konten tim secara berkala (**auto-sync setiap 5 hari**).

* **Target Awal (MVP Testing):** 3 Akun/Brand TikTok (publik), menarik **12 konten terbaru** per brand setiap 5 hari.
* **Skalabilitas:** Harus siap di-scale ke **8+ brand** langsung dari UI Admin Panel tanpa ubah kode.
* **Data Provider Phase 1:** **Apify** (`clockworks/tiktok-profile-scraper`), dirancang dengan arsitektur *pluggable provider interface* agar Phase 2 mudah menambah provider **TikTok API for Business (Official)** tanpa ubah skema database/UI.

### Scope Boundaries
* **In-Scope (Phase 1 MVP):**
  * Full Cloudflare stack (Workers + Hono + D1 + Cron Triggers + React Vite Pages/Assets).
  * Multi-Brand CRUD & pengaturan interval sync.
  * Auto-sync 5-harian via Cloudflare Cron + Apify Async Run & Webhook (anti-timeout).
  * Mode **Mock Sync / Seeder** (untuk verifikasi dashboard & grafik sebelum konsumsi kuota Apify asli).
  * 4 Halaman Dashboard interaktif dengan Global Cross-Filtering (per-brand, custom date range, top engagement, top profile growth, duration, search) & Export CSV.
* **Out-of-Scope (Phase 2):**
  * Multi-user RBAC Auth (Phase 1 cukup proteksi opsional via single `ADMIN_API_KEY` / Cloudflare Access).
  * TikTok Business API OAuth (Watch time, reach, demographics).
  * Cloudflare R2 cover-image caching.

---

## 2. Architecture & Tech Stack (100% Cloudflare)

### Monorepo Structure (`pnpm workspaces`)
```text
tiktok-brand-workspace/
├── packages/
│   └── shared/                 # Shared TypeScript interfaces, DTOs, metric formulas
├── apps/
│   ├── api/                    # Cloudflare Workers + Hono + Drizzle ORM + D1 + Cron
│   │   ├── src/
│   │   │   ├── db/             # schema.ts, migrations/
│   │   │   ├── providers/      # provider.interface.ts, apify.provider.ts, mock.provider.ts
│   │   │   ├── services/       # sync.service.ts, analytics.service.ts
│   │   │   ├── routes/         # brands.ts, sync.ts, webhooks.ts, analytics.ts
│   │   │   ├── jobs/           # scheduled.ts (Cloudflare Cron handler)
│   │   │   └── index.ts
│   │   └── wrangler.toml
│   └── web/                    # React + Vite + TypeScript + Tailwind CSS + shadcn/ui
│       ├── src/
│       │   ├── components/     # GlobalFilterBar, Charts, Tables, Modals
│       │   ├── pages/          # Overview, ContentExplorer, BrandDeepDive, WorkspaceAdmin
│       │   ├── hooks/          # useGlobalFilters (synced to URL), TanStack Query hooks
│       │   └── lib/            # api-client.ts, formatters.ts
│       └── vite.config.ts
└── PRD_PHASE1_MVP.md
```

### Core Technologies
* **Database:** Cloudflare D1 (SQLite) + Drizzle ORM (`drizzle-orm/d1`).
* **Backend & Cron:** Cloudflare Workers + Hono (`hono`).
* **Frontend:** React + Vite + TypeScript + Tailwind CSS + shadcn/ui + Recharts + TanStack Table v8 + TanStack Query v5 + Lucide Icons.
* **Environment / Secrets (`wrangler.toml` & Cloudflare Secrets):**
  * D1 Binding: `DB`
  * Cron Trigger: `0 23 * * *` (Jalan harian 23:00 UTC / 06:00 WIB untuk mengecek brand mana saja yang `last_synced_at` sudah ≥ `sync_interval_days`).
  * Secrets: `APIFY_API_TOKEN`, `WEBHOOK_SECRET`, `PUBLIC_API_BASE_URL`, `APIFY_COST_PER_1K_USD` (default `"3.0"`).

---

## 3. Database Schema (Cloudflare D1 / SQLite)

Semua timestamp disimpan dalam format **ISO-8601 UTC string** (`TEXT`) agar mudah difilter dengan `BETWEEN` di SQLite.

### 3.1 `brands`
```sql
CREATE TABLE brands (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  brand_name TEXT NOT NULL,
  tiktok_username TEXT NOT NULL UNIQUE, -- tanpa '@'
  avatar_url TEXT,
  is_active INTEGER NOT NULL DEFAULT 1, -- 1 = active, 0 = paused
  sync_interval_days INTEGER NOT NULL DEFAULT 5,
  videos_per_sync INTEGER NOT NULL DEFAULT 12,
  last_synced_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
```

### 3.2 `sync_logs`
```sql
CREATE TABLE sync_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  provider TEXT NOT NULL DEFAULT 'apify', -- 'apify' | 'mock' | 'tiktok_business'
  trigger_type TEXT NOT NULL,             -- 'cron' | 'manual' | 'mock'
  apify_run_id TEXT,
  status TEXT NOT NULL,                   -- 'pending' | 'running' | 'success' | 'failed'
  brands_targeted INTEGER NOT NULL DEFAULT 0,
  items_fetched INTEGER NOT NULL DEFAULT 0,
  estimated_cost_usd REAL NOT NULL DEFAULT 0,
  error_message TEXT,
  started_at TEXT NOT NULL,
  finished_at TEXT
);
```

### 3.3 `profile_snapshots` *(Append-only — untuk kalkulasi Account Growth & Trend)*
```sql
CREATE TABLE profile_snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  brand_id INTEGER NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  sync_log_id INTEGER NOT NULL REFERENCES sync_logs(id) ON DELETE CASCADE,
  followers INTEGER NOT NULL DEFAULT 0,
  following INTEGER NOT NULL DEFAULT 0,
  total_likes INTEGER NOT NULL DEFAULT 0,
  total_videos INTEGER NOT NULL DEFAULT 0,
  verified INTEGER NOT NULL DEFAULT 0,
  bio TEXT,
  synced_at TEXT NOT NULL
);
CREATE INDEX idx_profile_snapshots_brand_date ON profile_snapshots(brand_id, synced_at);
```

### 3.4 `videos` *(UPSERT by `video_id` — master konten + cache metrik terbaru untuk query cepat)*
```sql
CREATE TABLE videos (
  video_id TEXT PRIMARY KEY,
  brand_id INTEGER NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  caption TEXT,
  video_url TEXT NOT NULL,
  cover_url TEXT,
  duration_sec INTEGER NOT NULL DEFAULT 0,
  music_name TEXT,
  music_author TEXT,
  hashtags_json TEXT,                     -- JSON string array e.g. '["promo","fyp"]'
  published_at TEXT NOT NULL,             -- createTimeISO
  latest_views INTEGER NOT NULL DEFAULT 0,
  latest_likes INTEGER NOT NULL DEFAULT 0,
  latest_comments INTEGER NOT NULL DEFAULT 0,
  latest_shares INTEGER NOT NULL DEFAULT 0,
  latest_saves INTEGER NOT NULL DEFAULT 0,
  latest_er REAL NOT NULL DEFAULT 0,      -- Engagement Rate (%)
  latest_save_rate REAL NOT NULL DEFAULT 0,
  latest_share_rate REAL NOT NULL DEFAULT 0,
  prev_views INTEGER,                     -- Views dari sync sebelumnya (null jika sync pertama)
  views_delta INTEGER,                    -- latest_views - prev_views
  last_synced_at TEXT NOT NULL
);
CREATE INDEX idx_videos_brand_pub ON videos(brand_id, published_at);
CREATE INDEX idx_videos_pub ON videos(published_at);
CREATE INDEX idx_videos_er ON videos(latest_er DESC);
```

### 3.5 `video_snapshots` *(Append-only — histori kenaikan metrik per video)*
```sql
CREATE TABLE video_snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  video_id TEXT NOT NULL REFERENCES videos(video_id) ON DELETE CASCADE,
  brand_id INTEGER NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
  sync_log_id INTEGER NOT NULL REFERENCES sync_logs(id) ON DELETE CASCADE,
  views INTEGER NOT NULL DEFAULT 0,
  likes INTEGER NOT NULL DEFAULT 0,
  comments INTEGER NOT NULL DEFAULT 0,
  shares INTEGER NOT NULL DEFAULT 0,
  saves INTEGER NOT NULL DEFAULT 0,
  er REAL NOT NULL DEFAULT 0,
  synced_at TEXT NOT NULL
);
CREATE INDEX idx_video_snapshots_vid_date ON video_snapshots(video_id, synced_at);
```

---

## 4. Data Ingestion & Apify Integration Spec

### 4.1 Anti-Timeout Async Flow (Wajib untuk Cloudflare Workers)
Jangan menggunakan endpoint sinkron (`run-sync`) di production Worker karena berisiko timeout saat brand bertambah. Gunakan pola **Async Trigger + Webhook**:
1. **Trigger (Cron / Manual):**
   * Query `brands` dengan `is_active = 1`.
   * Untuk Cron harian: filter hanya brand yang `last_synced_at IS NULL` atau `(now - last_synced_at) >= sync_interval_days` (dalam jam, misal `>= 118 jam` agar tidak meleset karena beda menit).
   * Buat baris di `sync_logs` (`status = 'running'`).
   * Tembak Apify Async Run:
     `POST https://api.apify.com/v2/acts/clockworks~tiktok-profile-scraper/runs?token={APIFY_API_TOKEN}&webhooks={BASE64_WEBHOOK_JSON}`
   * **Payload Apify:**
     ```json
     {
       "profiles": ["username_1", "username_2", "username_3"],
       "profileScrapeSections": ["videos"],
       "profileSorting": "latest",
       "resultsPerPage": 12,
       "excludePinnedPosts": true,
       "shouldDownloadVideos": false,
       "shouldDownloadCovers": false,
       "shouldDownloadAvatars": false
     }
     ```
   * **Konfigurasi Webhook Ad-Hoc (Base64 encoded):**
     * `eventTypes`: `["ACTOR.RUN.SUCCEEDED", "ACTOR.RUN.FAILED", "ACTOR.RUN.ABORTED"]`
     * `requestUrl`: `{PUBLIC_API_BASE_URL}/api/webhooks/apify?secret={WEBHOOK_SECRET}&syncLogId={syncLogId}`
2. **Webhook Receiver (`POST /api/webhooks/apify`):**
   * Validasi query `secret === env.WEBHOOK_SECRET`.
   * Jika status gagal → update `sync_logs` (`status = 'failed'`, `error_message`, `finished_at`).
   * Jika sukses → fetch dataset dari `GET https://api.apify.com/v2/datasets/{resource.defaultDatasetId}/items?token={APIFY_API_TOKEN}`.
   * Jalankan parser → batch insert ke `profile_snapshots`, upsert `videos` (sambil mengisi `prev_views` & `views_delta` dari record existing), insert `video_snapshots`, update `brands.last_synced_at` & `brands.avatar_url`, dan tutup `sync_logs` (`status = 'success'`, `items_fetched`, `estimated_cost_usd`).

### 4.2 Field Mapping & Metric Formulas
* **Profile (`item.authorMeta` — deduplikasi 1x per `authorMeta.name` per sync):**
  * `followers` = `authorMeta.fans`
  * `following` = `authorMeta.following`
  * `total_likes` = `authorMeta.heart`
  * `total_videos` = `authorMeta.video`
  * `avatar_url` = `authorMeta.avatar`
  * `verified` = `authorMeta.verified ? 1 : 0`
  * `bio` = `authorMeta.signature`
* **Video (`item`):**
  * `video_id` = `item.id`
  * `caption` = `item.text`
  * `published_at` = `item.createTimeISO`
  * `video_url` = `item.webVideoUrl`
  * `cover_url` = `item.videoMeta?.coverUrl`
  * `duration_sec` = `item.videoMeta?.duration ?? 0`
  * `music_name` = `item.musicMeta?.musicName`
  * `music_author` = `item.musicMeta?.musicAuthor`
  * `hashtags_json` = `JSON.stringify((item.hashtags || []).map(h => h.name))`
  * `views` = `item.playCount ?? 0`, `likes` = `item.diggCount ?? 0`, `comments` = `item.commentCount ?? 0`, `shares` = `item.shareCount ?? 0`, `saves` = `item.collectCount ?? 0`
* **Formulas (simpan dibulatkan 2 desimal):**
  * `ER (%)` = `views > 0 ? ((likes + comments + shares + saves) / views) * 100 : 0`
  * `Save Rate (%)` = `views > 0 ? (saves / views) * 100 : 0`
  * `Share Rate (%)` = `views > 0 ? (shares / views) * 100 : 0`
  * `Estimated Cost ($)` = `(items_fetched / 1000) * Number(APIFY_COST_PER_1K_USD)`
  * `Performance Tier` (dihitung dinamis terhadap rata-rata views brand terkait di range filter aktif):
    * `outperformer`: `views >= 1.5 * brandAvgViews`
    * `underperformer`: `views < 0.5 * brandAvgViews`
    * `normal`: sisanya

---

## 5. Backend REST API Specification (Hono)

Semua endpoint analitik mendukung query parameter global:
`?brandIds=1,2,3&from=2026-11-01&to=2026-11-27` *(jika `brandIds` kosong = semua brand aktif)*.

### 5.1 Brands Management
* `GET /api/brands` — List semua brand + latest follower count + `next_sync_due_at`.
* `POST /api/brands` — Tambah brand baru (`brand_name`, `tiktok_username`, `sync_interval_days`, `videos_per_sync`).
* `PATCH /api/brands/:id` — Edit config / toggle `is_active`.
* `DELETE /api/brands/:id` — Hapus brand beserta snapshotnya.

### 5.2 Sync & Quota Control
* `POST /api/sync/trigger` — Trigger manual Apify Async Run (body opsional `{ brandIds?: number[] }`).
* `POST /api/sync/mock` — Generate data simulasi realistis (3 brand × 3 periode snapshot @ 5 hari + 12 video/brand) untuk testing penuh UI tanpa biaya Apify.
* `POST /api/webhooks/apify` — Receiver callback dari Apify.
* `GET /api/sync/logs` — Riwayat sync terbaru (limit 50).
* `GET /api/sync/quota` — Total `items_fetched` & `estimated_cost_usd` pada bulan kalender berjalan vs batas gratis `$5.00`.

### 5.3 Analytics & Reporting
* `GET /api/analytics/overview`
  * Mengembalikan:
    1. `kpis`: `totalFollowers`, `followerGrowth`, `followerGrowthPct`, `totalViews`, `avgEr`, `totalVideos`, `avgViewsPerVideo`, `isBaseline` *(boolean jika baru ada 1 snapshot)*.
    2. `profileGrowthLeaderboard`: Array per brand (`brandId`, `brandName`, `username`, `startFollowers`, `endFollowers`, `netGrowth`, `growthPct`, `likesGrowth`, `videosPublished`) — sortable by absolute atau percentage growth.
    3. `trendSeries`: Time-series snapshot per tanggal sync per brand (followers & cumulative views).
    4. `topVideos`: Top 5 video dengan `latest_er` tertinggi (atau parameter `topBy=er|views|saves|shares`) di dalam date range.
* `GET /api/analytics/videos`
  * Query tambahan: `sortBy` (`er`|`views`|`likes`|`saves`|`shares`|`comments`|`published_at`|`views_delta`), `order` (`desc`|`asc`), `duration` (`all`|`short`|`medium`|`long`), `tier` (`all`|`outperformer`|`normal`|`underperformer`), `search` (caption / hashtag / music), `page`, `limit`.
  * Mengembalikan daftar video beserta field komputasi `performanceTier` & `brandAvgViews`.
* `GET /api/analytics/videos/export` — Mengembalikan `text/csv` sesuai filter aktif di atas.
* `GET /api/analytics/brands/compare`
  * Query: `brandIds`, `from`, `to`.
  * Mengembalikan perbandingan head-to-head antar brand (avg views, avg ER, avg save rate, avg share rate, posting frequency, follower growth, breakdown performa by duration bucket & by upload day-of-week).

---

## 6. Web Dashboard UI/UX Specification

### 6.1 Global Sticky Filter Bar (Sync ke URL Query Params)
Selalu tampil di atas seluruh tab analytics (`Overview`, `Content Explorer`, `Brand Deep-Dive`):
1. **Multi-Brand Select Dropdown** (`All Brands` / pilih kombinasi brand).
2. **Custom Date Range Picker** (Preset: `Last 5 Days`, `Last 14 Days`, `Last 30 Days`, `This Month`, `Last 90 Days` + Custom Calendar Start–End).
3. **Reset Filters** button + **Last Synced Indicator**.

### 6.2 4 Halaman Utama (Sidebar Navigation)
1. **Tab 1 — Executive Overview**
   * **Row 1:** 4 KPI Summary Cards (`Total Followers` + badge growth, `Total Views`, `Avg Engagement Rate %`, `Videos Published & Avg Views`). Jika baru 1 snapshot, tampilkan badge netral `Baseline`.
   * **Row 2 (2 Kolom):**
     * **Top Profile Account Growth Leaderboard** dengan toggle `Absolute (+)` vs `Percentage (%)`.
     * **Multi-Brand Growth Trend (Recharts LineChart)** dengan toggle metrik `Followers` vs `Total Likes`.
   * **Row 3:** **Top Engagement Content Spotlight** (Grid 5 kartu video dengan cover thumbnail + fallback placeholder, badge Brand, ER%, Views, Saves, Shares, link eksternal ke TikTok).
2. **Tab 2 — Content Explorer**
   * Sub-filter bar: Search input (caption/#hashtag/music), Duration filter (`<15s`, `15–60s`, `>60s`), Performance Tier filter (`Outperformer`, `Normal`, `Underperformer`), Sort selector, tombol **Export CSV**.
   * **Interactive TanStack Table:** Thumbnail + Caption + Brand Badge | Published Date | Duration | Views | Δ Views | Likes | Comments | Shares | Saves | **ER%** | Save Rate% | Share Rate% | Tier Badge.
3. **Tab 3 — Brand Deep-Dive & Compare**
   * Mode **Head-to-Head Comparison** (Side-by-side KPI cards + Bar Chart komparasi Avg Views & Avg ER antar brand terpilih).
   * Breakdown **Best Day to Post** (Bar Chart rata-rata views berdasarkan hari upload Senin–Minggu) & **Duration Performance** (`Short` vs `Medium` vs `Long`).
4. **Tab 4 — Workspace & Sync Control**
   * **Apify Free-Tier Quota Meter:** Progress bar pemakaian bulan ini (`$X.XX / $5.00` & jumlah baris terserap) + countdown jadwal auto-sync berikutnya.
   * **Brand Manager Table + Modal:** Tambah/Edit/Pause/Hapus brand (`brand_name`, `tiktok_username`, `sync_interval_days`, `videos_per_sync`).
   * **Action Controls:** Tombol **"Sync Now (Apify)"** (dengan konfirmasi jumlah estimasi baris) dan tombol **"Seed Mock Data"** (untuk testing lokal/staging).
   * **Sync Logs Table:** Status real-time (`running`, `success`, `failed`), provider, jumlah item, estimasi biaya, timestamp, pesan error jika ada.

---

## 7. Execution Milestones & Acceptance Criteria (Untuk Antigravity Agent)

Agent disarankan mengeksekusi secara berurutan per milestone:

* **Milestone 1 — Workspace Scaffolding & D1 Schema**
  * Setup `pnpm` monorepo (`packages/shared`, `apps/api`, `apps/web`), `wrangler.toml`, dan Drizzle schema + initial SQL migration untuk 5 tabel D1.
  * *Done when:* `wrangler d1 migrations apply --local` sukses tanpa error.
* **Milestone 2 — Backend API + Mock Provider + Apify Async Webhook**
  * Implementasi Hono routes (`brands`, `sync`, `webhooks`, `analytics`), Cloudflare Cron handler (`scheduled`), `MockProvider`, dan `ApifyProvider`.
  * *Done when:* `POST /api/sync/mock` mengisi 3 brand × 3 periode snapshot di D1 lokal, dan seluruh endpoint `/api/analytics/*` mengembalikan JSON akurat sesuai filter `brandIds`, `from`, `to`, dan `sortBy`.
* **Milestone 3 — Multi-Brand Web Dashboard Frontend**
  * Bangun 4 halaman UI + Global Sticky Filter Bar (URL-synced) + Recharts + TanStack Table + Export CSV + fallback cover image + loading/empty states.
  * *Done when:* Semua filter (per-brand, custom date range, top engagement, top profile growth, duration, search) merespons secara real-time di data mock tanpa error console.
* **Milestone 4 — Live Testing (3 Brands on Apify) & Cloudflare Deployment**
  * Deploy `apps/api` ke Cloudflare Workers & `apps/web` ke Cloudflare Pages/Assets, set secrets (`APIFY_API_TOKEN`, `WEBHOOK_SECRET`), input 3 username brand asli di Tab 4, klik **"Sync Now"**, dan verifikasi callback Webhook Apify berhasil mengisi D1 dan tampil rapi di Dashboard.

---

Tinggal lempar PRD ini ke Antigravity, bro—agent-nya sudah punya semua kontrak teknis dari database sampai UI tanpa ambigu. Kalau nanti di tengah jalan pas setup Wrangler/D1 atau Webhook Apify ada error yang nyangkut, tinggal lempar balik ke sini!