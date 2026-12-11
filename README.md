# Brand Social Pulse — Multi-Brand TikTok & Instagram Content Tracker

100% Cloudflare-based Multi-Brand Social Media Content Analytics Dashboard (**Cloudflare Workers + Hono + D1 + Drizzle ORM + Cron Triggers + React Vite + Tailwind CSS + Recharts + TanStack Table + Apify Async Webhooks**).

> **Clean Starter Edition:** This repository ships with **zero pre-registered API tokens, zero hardcoded credentials, and a completely blank D1 database schema** ready for your own workspace setup.

## Key Features

- **Executive Overview:** Cross-brand KPIs (Followers & Growth, Total Views, Avg ER%, Total Posts), daily trends, and top content spotlight.
- **Content Explorer:** Full filterable table (Platform, Organic vs Ads, Content Type, Duration, Performance Tier), manual Ads toggle, **PDF Audit Export (Win vs Bad)** with clickable post links, and CSV export.
- **Brand Deep-Dive:** Head-to-head brand comparison, TikTok vs Instagram split, best upload day analysis, and optimal duration buckets.
- **Anti-Bias Winning Content Scoring:** Automatically labels posts as **Outperformer / WIN (`>= 1.5x`)**, **Normal (`0.5x – 1.49x`)**, or **Underperformer / BAD (`< 0.5x`)** separately per `(brand, platform/format, organic/ads)` group.
- **Built-in Help & Formula Guide:** Includes an interactive **Bantuan & Cara Pakai** page in the left sidebar (with a Winning Content calculator & FAQ) plus a shareable PDF guide in `docs/Panduan_Rumus_Winning_Content.pdf`.
- **Workspace & Sync Control:** Manage tracked brands, Apify sync intervals/quotas, manual & scheduled syncs, and optional Meta / TikTok Ads auto-labeling.

## Monorepo Structure

```text
├── packages/
│   └── shared/          # Shared TypeScript DTOs & metric formulas (ER%, Save/Share Rate, Performance Tiers)
├── apps/
│   ├── api/             # Cloudflare Workers + Hono + Drizzle ORM + D1 migrations + Cron + Apify/Ads Providers
│   └── web/             # React + Vite + TypeScript + Tailwind CSS + Recharts + TanStack Table/Query
├── docs/
│   └── Panduan_Rumus_Winning_Content.pdf
├── PRD_PHASE1_MVP.md
└── PRD_PHASE2_MVP.md
```

---

## Local Development Quick Start

### 1. Install Dependencies
```bash
pnpm install
```

### 2. Initialize Blank Local D1 Database
Apply the schema migrations to create a clean, empty local SQLite/D1 database:
```bash
pnpm db:migrate:local
```

### 3. Configure Local Environment Variables (Optional for Mock Mode)
Copy `apps/api/.dev.vars.example` to `apps/api/.dev.vars` and fill in your own tokens if you want live scraping or Ads detection:
```env
APIFY_API_TOKEN=
WEBHOOK_SECRET=change-this-random-webhook-secret
PUBLIC_API_BASE_URL=http://localhost:8787
APIFY_COST_PER_1K_USD=3.0
APIFY_IG_COST_PER_1K_PROFILES_USD=2.6
APIFY_IG_REEL_COST_PER_1K_USD=2.6
META_ACCESS_TOKEN=
TIKTOK_ADS_ACCESS_TOKEN=
ADMIN_API_KEY=
```

### 4. Run Backend API & Frontend Dashboard
Open two terminals:
```bash
pnpm dev:api   # http://localhost:8787
pnpm dev:web   # http://localhost:5173 (proxies /api -> :8787)
```

Open `http://localhost:5173`. The database starts completely empty—you can either add your own brands in **Workspace & Sync** or click **"Seed Mock Data (3 Brands)"** to test with fictional sample data locally.

---

## Deploy Your Own Instance to Cloudflare Workers

This project uses Cloudflare Workers Static Assets (`apps/api/wrangler.toml`) so a single Worker serves both the React Dashboard (`/`) and the Hono API (`/api/*`) plus the daily Cron Trigger (`0 23 * * *`).

### 1. Login to Cloudflare
```bash
npx wrangler login
```

### 2. Create a Fresh D1 Database
```bash
cd apps/api
npx wrangler d1 create content-tracker-db
```
Copy the generated `database_id` into `apps/api/wrangler.toml`, and update `PUBLIC_API_BASE_URL` to your Worker's `workers.dev` URL (or custom domain).

### 3. Apply Migrations to Remote D1 (Blank Schema)
From the repository root:
```bash
pnpm db:migrate:remote
```

### 4. Configure Your Own Worker Secrets
```bash
cd apps/api
npx wrangler secret put APIFY_API_TOKEN
npx wrangler secret put WEBHOOK_SECRET

# Optional: Auto-label Instagram UEP Ads & TikTok Spark Ads
npx wrangler secret put META_ACCESS_TOKEN
npx wrangler secret put TIKTOK_ADS_ACCESS_TOKEN

# Optional: Protect admin routes with an API key
npx wrangler secret put ADMIN_API_KEY
```

### 5. Build & Deploy
From the repository root:
```bash
pnpm build
pnpm deploy:api
```
