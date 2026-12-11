Keren bro, cepat banget eksekusinya! Karena sistem TikTok kamu sudah *live & working* di Cloudflare D1, kuncinya adalah membuat **PRD Phase 2 (Additive / Non-Breaking)** supaya agent di Antigravity **tidak men-drop tabel lama**, tidak merusak data TikTok yang sudah masuk, dan cukup melakukan `ALTER TABLE ADD COLUMN` + menambah provider Instagram secara modular.

Silakan langsung simpan dokumen di bawah ini sebagai **`PRD_PHASE2_INSTAGRAM.md`** di root repo kamu lalu kasih ke agent Antigravity.

---

# PRD Phase 2 — Add Instagram Multi-Brand Integration (Non-Breaking Upgrade)

## 1. Context & Golden Rules for Agent
Sistem **Phase 1 (TikTok Only)** sudah berjalan di production/local menggunakan Cloudflare Workers + Hono + Drizzle ORM + Cloudflare D1 + React Vite Dashboard.

Tugas Phase 2 ini adalah **menambahkan dukungan Instagram** ke sistem *existing* dengan konteks sync yang sama (**12 konten terakhir per brand, auto-sync tiap 5 hari**).

### ⚠️ Non-Breaking Constraints (WAJIB DIPATUHI)
1. **DILARANG `DROP TABLE` atau merombak paksa struktur tabel existing** (`brands`, `sync_logs`, `profile_snapshots`, `videos`, `video_snapshots`). Semua migrasi D1 wajib bersifat **additive (`ALTER TABLE ... ADD COLUMN`)** dengan nilai `DEFAULT` aman agar seluruh data TikTok lama otomatis bertag `'tiktok'`.
2. **Jangan ubah nama tabel `videos`** di D1 agar query & relasi TikTok existing tidak rusak—gunakan tabel `videos` sebagai tabel konten terpadu (*unified content table*) dengan pembeda kolom `platform` dan `content_type`.
3. Seluruh fitur TikTok existing (Cron, Webhook, Mock, 4 Tab Dashboard) harus tetap 100% berjalan normal setelah perubahan.

---

## 2. Database Migration Spec (Cloudflare D1 — Additive Only)

Buat file migrasi baru (misal `0002_add_instagram.sql`) dan update `apps/api/src/db/schema.ts` (Drizzle):

```sql
-- 1. Tambah konfigurasi Instagram di tabel brands
ALTER TABLE brands ADD COLUMN instagram_username TEXT;
ALTER TABLE brands ADD COLUMN instagram_avatar_url TEXT;
ALTER TABLE brands ADD COLUMN instagram_enabled INTEGER NOT NULL DEFAULT 0;
ALTER TABLE brands ADD COLUMN instagram_last_synced_at TEXT;

CREATE UNIQUE INDEX idx_brands_ig_username
  ON brands(instagram_username)
  WHERE instagram_username IS NOT NULL;

-- 2. Tambah penanda platform di sync_logs
ALTER TABLE sync_logs ADD COLUMN platform TEXT NOT NULL DEFAULT 'tiktok'; -- 'tiktok' | 'instagram'

-- 3. Tambah penanda platform di profile_snapshots
ALTER TABLE profile_snapshots ADD COLUMN platform TEXT NOT NULL DEFAULT 'tiktok';
CREATE INDEX idx_profile_snapshots_brand_plat_date
  ON profile_snapshots(brand_id, platform, synced_at);

-- 4. Tambah penanda platform, tipe konten, & ER by Followers di tabel videos
ALTER TABLE videos ADD COLUMN platform TEXT NOT NULL DEFAULT 'tiktok';
ALTER TABLE videos ADD COLUMN content_type TEXT NOT NULL DEFAULT 'video'; -- 'video' | 'reel' | 'image' | 'carousel'
ALTER TABLE videos ADD COLUMN latest_er_by_followers REAL NOT NULL DEFAULT 0;
CREATE INDEX idx_videos_platform_pub ON videos(platform, published_at);

-- 5. Tambah penanda platform di video_snapshots
ALTER TABLE video_snapshots ADD COLUMN platform TEXT NOT NULL DEFAULT 'tiktok';
```

### Aturan Pencegahan Bentrok ID (`video_id`)
* Data TikTok tetap menggunakan `video_id` asli (numeric string).
* Data Instagram **WAJIB** diberi prefix: `ig_${post.shortCode || post.id}` agar tidak pernah bentrok dengan PK TikTok.

---

## 3. Apify Instagram Provider & Async Webhook Spec

### 3.1 Actor & Endpoint
* **Actor ID:** `apify~instagram-profile-scraper` *(Tarif Free Plan: **$2.60 / 1.000 profil**; 1 hasil profil sudah otomatis berisi 12 konten terakhir di `latestPosts` tanpa biaya per post).*
* **Trigger URL (Async + Webhook — pola sama persis dengan TikTok):**
  `POST https://api.apify.com/v2/acts/apify~instagram-profile-scraper/runs?token={APIFY_API_TOKEN}&webhooks={BASE64_WEBHOOK_JSON}`
* **Request Body Payload:**
  ```json
  {
    "usernames": ["ig_username_1", "ig_username_2", "ig_username_3"]
  }
  ```
* **Environment Variable Tambahan:**
  * `APIFY_IG_COST_PER_1K_PROFILES_USD` (default `"2.6"`).

### 3.2 Dispatching di Webhook Existing (`POST /api/webhooks/apify`)
* Saat menerima callback dengan `syncLogId`, baca `sync_logs.platform`:
  * Jika `'tiktok'` → jalankan parser TikTok existing.
  * Jika `'instagram'` → jalankan parser Instagram baru (`parseInstagramDataset`).
* **Perhitungan Biaya Instagram:** Hitung berdasarkan jumlah **profil** yang dikembalikan dataset (bukan jumlah post):
  `estimated_cost_usd = (profilesFetchedCount / 1000) * Number(APIFY_IG_COST_PER_1K_PROFILES_USD)`.

### 3.3 Exact Field Mapping (Apify Instagram → D1)
Setiap item di dataset `apify/instagram-profile-scraper` adalah **1 object Profil** yang di dalamnya terdapat array `latestPosts[]` (maks 12 item):

* **Profile Mapping → `profile_snapshots` (`platform = 'instagram'`):**
  * Match `brand_id` berdasarkan `LOWER(brands.instagram_username) = LOWER(profile.username)`.
  * `followers` = `profile.followersCount ?? 0`
  * `following` = `profile.followsCount ?? 0`
  * `total_videos` = `profile.postsCount ?? 0` *(jumlah total post di profil IG)*
  * `total_likes` = sum `likesCount` dari `latestPosts` *(karena IG tidak punya total lifetime likes di profil; simpan 0 atau sum latestPosts secara konsisten)*
  * `verified` = `profile.verified ? 1 : 0`
  * `bio` = `profile.biography ?? ''`
  * Update `brands.instagram_avatar_url = profile.profilePicUrlHD || profile.profilePicUrl` dan `brands.instagram_last_synced_at = syncedAt`.

* **Post Mapping (`profile.latestPosts[]`) → `videos` & `video_snapshots` (`platform = 'instagram'`):**
  * `video_id` = `ig_${post.shortCode || post.id}`
  * `content_type` mapping:
    * `post.type === 'Video'` → `'reel'`
    * `post.type === 'Sidecar'` → `'carousel'`
    * Lainnya (`'Image'`) → `'image'`
  * `caption` = `post.caption ?? ''`
  * `video_url` = `post.url || https://www.instagram.com/p/${post.shortCode}/`
  * `cover_url` = `post.displayUrl ?? null`
  * `duration_sec` = `Math.round(post.videoDuration ?? 0)`
  * `hashtags_json` = `JSON.stringify(post.hashtags ?? [])`
  * `published_at` = `post.timestamp` (ISO-8601 UTC)
  * **Guard Hidden Likes (PENTING!):** Instagram mengembalikan `likesCount: -1` jika kreator menyembunyikan jumlah like. **WAJIB clamp:**
    * `likes = Math.max(0, post.likesCount ?? 0)`
    * `comments = Math.max(0, post.commentsCount ?? 0)`
    * `views = content_type === 'reel' ? Math.max(0, post.videoPlayCount ?? post.videoViewCount ?? 0) : 0` *(prioritaskan `videoPlayCount` karena `videoViewCount` sering null/stale di Instagram)*
    * `shares = 0`, `saves = 0` *(tidak tersedia di data publik IG)*.

* **Formula Engagement Rate Instagram:**
  * `latest_er_by_followers` = `followers > 0 ? round2(((likes + comments) / followers) * 100) : 0`
  * `latest_er`:
    * Untuk `content_type === 'reel'` dan `views > 0`: `round2(((likes + comments) / views) * 100)`
    * Untuk `image` / `carousel` (yang tidak punya views): gunakan nilai `latest_er_by_followers` agar tetap bisa di-ranking adil saat filter **Top Engagement**.
  * `latest_save_rate = 0`, `latest_share_rate = 0`.
  * Tetap hitung `prev_views` & `views_delta` untuk `reel` saat upsert.

---

## 4. Backend API & Cron Upgrades (Backward-Compatible)

### 4.1 Cron Trigger (`scheduled.ts`)
Di cron harian existing, lakukan pengecekan secara **independen per platform**:
1. Cek brand aktif yang jadwal TikTok-nya jatuh tempo (`last_synced_at`) → jika ada, trigger run TikTok.
2. Cek brand aktif dengan `instagram_enabled = 1 AND instagram_username IS NOT NULL` yang `instagram_last_synced_at` null atau sudah ≥ `sync_interval_days` → jika ada, trigger run Instagram terpisah.

### 4.2 Sync & Brand Endpoints
* `POST /api/brands` & `PATCH /api/brands/:id`:
  * Terima field baru opsional: `instagram_username` (strip `@` & trim, kosongkan jadi `null`), `instagram_enabled` (`boolean`).
* `POST /api/sync/trigger`:
  * Terima body opsional `{ platform?: 'tiktok' | 'instagram' | 'all', brandIds?: number[] }` (default `'all'`).
* `POST /api/sync/mock`:
  * Terima `{ platform?: 'tiktok' | 'instagram' | 'all' }` agar bisa menguji grafik & filter Instagram pakai data simulasi (termasuk tipe `reel`, `image`, `carousel`) sebelum tembak Apify asli.
* `GET /api/sync/quota`:
  * Kembalikan total pemakaian bulan ini **plus breakdown per platform**: `{ totalCostUsd, limitUsd: 5.0, byPlatform: { tiktok: { items, costUsd }, instagram: { items, costUsd } } }`.

### 4.3 Analytics Endpoints
Tambahkan query param opsional berikut ke `/api/analytics/overview`, `/api/analytics/videos`, `/api/analytics/videos/export`, dan `/api/analytics/brands/compare`:
* `platform`: `'all' | 'tiktok' | 'instagram'` *(default `'all'`)*.
* `contentType` *(khusus `/videos` & `/export`)*: `'all' | 'video' | 'reel' | 'image' | 'carousel'`.

**Aturan Agregasi saat `platform=all`:**
* `profileGrowthLeaderboard` menampilkan per kombinasi `(brand, platform)` atau menyertakan badge platform agar pertumbuhan follower TikTok dan Instagram per brand tidak saling mengaburkan (atau di-group per brand dengan rincian `tiktokGrowth` + `igGrowth` ketika `platform=all`).
* `performanceTier` (`Outperformer`/`Normal`/`Underperformer`) dihitung terhadap rata-rata **brand + platform yang sama** (khusus IG `image`/`carousel`, hitung berbasis rata-rata `likes + comments` karena `views = 0`).

---

## 5. Frontend Dashboard Updates (Minimal & Clean)

1. **Global Sticky Filter Bar:**
   * Tambahkan **Platform Segmented Toggle / Dropdown**: `All Platforms` | `TikTok` | `Instagram` — sinkron dengan URL query param `?platform=...`.
2. **Tab 1 — Executive Overview:**
   * Tampilkan badge/ikon platform (TikTok / Instagram) pada setiap baris **Top Profile Account Growth Leaderboard** dan setiap kartu **Top Engagement Content Spotlight**.
   * Pada kartu konten Instagram bertipe `Image`/`Carousel`, tampilkan metrik utama `Likes`, `Comments`, dan `ER (by Followers)` alih-alih `0 Views`.
3. **Tab 2 — Content Explorer:**
   * Tambahkan sub-filter **Content Type** (`All` | `Video` | `Reel` | `Image` | `Carousel`).
   * Tambahkan badge **Platform** & **Type** di sebelah caption.
   * **UX Guard (Penting!):**
     * Untuk baris `platform === 'instagram'`, tampilkan **`—`** (dash abu-abu dengan tooltip *"Not available on public IG"*) di kolom `Shares`, `Saves`, `Save Rate`, dan `Share Rate` — jangan tampilkan `0`.
     * Untuk baris `image` / `carousel`, tampilkan **`—`** di kolom `Views` & `Δ Views`.
     * Tambahkan tooltip kecil pada angka `ER%` untuk menjelaskan apakah dihitung *by Views* (TikTok / IG Reel) atau *by Followers* (IG Photo/Carousel).
4. **Tab 3 — Brand Deep-Dive & Compare:**
   * Saat memilih 1 brand dengan `platform=all`, tampilkan kartu ringkasan **Cross-Platform Split (TikTok vs Instagram)** berdampingan (Followers, Avg ER, Total Konten) sehingga tim bisa langsung melihat brand tersebut lebih kuat di TikTok atau di Instagram.
5. **Tab 4 — Workspace & Sync Control:**
   * Update Modal **Add / Edit Brand**: tambahkan input opsional **Instagram Username** (tanpa `@`) + switch **Enable Instagram Sync**.
   * Update tombol manual sync: sediakan pilihan **Sync All**, **Sync TikTok Only**, dan **Sync Instagram Only** (plus tombol Mock untuk IG).
   * Update **Apify Quota Meter**: tampilkan total bar gabungan `$X.XX / $5.00` dengan sub-label `TikTok: $X.XX • Instagram: $X.XX`.
   * Tambahkan kolom/badge **Platform** di tabel `Sync Logs`.

---

## 6. Execution Milestones & Verification Checklist (Agent)

* **Step 1 — Non-Breaking D1 Migration:** Buat `0002_add_instagram.sql`, update Drizzle `schema.ts`, jalankan migrasi lokal (`wrangler d1 migrations apply --local`) dan pastikan data TikTok existing masih terbaca 100% utuh.
* **Step 2 — Backend Provider, Webhook, & API:** Implementasikan `apify-instagram.provider.ts`, update webhook dispatcher, Cron handler, Mock IG generator, dan filter `?platform` + `?contentType` di seluruh endpoint analytics.
* **Step 3 — Frontend Multi-Platform UI:** Tambahkan Platform Filter di Global Filter Bar, penyesuaian badge/`—` pada Content Explorer, Cross-Platform Split di Brand Deep-Dive, serta input IG & breakdown kuota di Admin Panel.
* **Step 4 — Verification:**
  1. Jalankan `POST /api/sync/mock` untuk Instagram → pastikan filter `All` / `TikTok` / `Instagram` dan `Content Type` bekerja mulus tanpa error.
  2. Deploy migrasi D1 remote (`--remote`), isi 3 username IG brand di Tab 4, klik **Sync Instagram Only**, pastikan callback webhook berhasil menyimpan 3 profil + 36 konten (`latestPosts`) dengan estimasi biaya hanya **~$0.008** per run!

---

Langsung lempar ke Antigravity bro—karena migrasinya 100% additive (`ALTER TABLE`), data TikTok yang sudah kamu tarik kemarin aman dan nggak perlu reset database!