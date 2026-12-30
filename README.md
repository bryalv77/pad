# Pad

A simple shared notepad & workspace suite. Built with React + Vite, backed 100% by **Cloudflare** (Pages, Workers, SQLite Durable Objects with WebSockets, R2, Turnstile) and **Neon PostgreSQL** (Hono + Better Auth).

## Develop

```bash
pnpm install
pnpm run backend:dev   # Hono + Durable Objects Worker on :8787
pnpm run dev           # Vite dev server on :5173 (proxies /api/* + WebSockets)
```

Copy `.env.example` to `.env` and fill in `VITE_TURNSTILE_SITE_KEY`.

## Editor features

- **Fonts** — ten web-safe font stacks (Arial, Georgia, Verdana, Times, Courier, …). The choice applies to the whole pad and is saved with it.
- **Markdown** — the *Markdown* toggle switches between the rich editor and a raw Markdown source editor, converting content both ways. Inside Markdown mode, **Write / Preview** switches between the source and a sanitized rendered preview.
- **Sheets** — choose *Pad* or *Sheet* when creating, or toggle **Sheet** in the editor later. Supports `SUM`, `AVERAGE`, `MIN`, `MAX`, `COUNT`, arithmetic (`+ - * /`), cell references and ranges (`A1:B5`), charts, multi-tab sheets, and live sync.
- **Whiteboard & Slides** — interactive canvas and slide deck modes with real-time Durable Object WebSocket sync.
- **PDF** — full PDF workspace (editing, annotations, forms, signatures & certificates, OCR, redaction, organize/split/combine/compare, Word/Excel/PowerPoint/HTML/image export, compression, flatten, password protection, accessibility & PDF/A) backed by **Cloudflare R2** (`PDF_BUCKET` → `pad-files`) via `functions/api/pdf.ts`.
- **Workspace Suite (47 native React + TypeScript apps)** — built natively in `src/apps/` with Tailwind CSS v4, shadcn/ui, Lucide icons, lazy code-splitting, local-first persistence, and optional cloud sync via our Hono + Better Auth + NeonDB backend. Collaboration, Productivity, Finance and Business apps require a signed-in account; the remaining categories stay available in guest mode.

## Backend (`pad-api` Worker: Hono + Durable Objects + Better Auth + NeonDB + R2)

The `backend/` workspace is a private Cloudflare Worker (`workers_dev: false`, bound to Cloudflare Pages via the `BACKEND` Service Binding) built with:
- **SQLite Durable Objects** (`PadRoom`, `PadQuota`) for real-time shared pads over **WebSockets (Hibernation API)**, per-user quotas/cooldowns, and automatic expiry via Durable Object Alarms.
- **Hono + Better Auth + Drizzle ORM + Neon PostgreSQL** for accounts, sessions, KV state, and shared rooms.
- **Cloudflare R2** (`STORAGE_BUCKET` → `pad-files`) for uploaded user files and PDFs.

```bash
# 1. Configure local secrets
cp backend/.dev.vars.example backend/.dev.vars

# 2. Push schema to Neon PostgreSQL (or apply backend/drizzle/0000_init.sql)
DATABASE_URL="postgresql://..." pnpm run backend:db:push

# 3. Run backend locally alongside Vite (`pnpm run dev`)
pnpm run backend:dev

# 4. Configure production secrets & deploy with Wrangler
cd backend
wrangler secret put DATABASE_URL
wrangler secret put BETTER_AUTH_SECRET
# Optional Google OAuth:
# wrangler secret put GOOGLE_CLIENT_ID
# wrangler secret put GOOGLE_CLIENT_SECRET
pnpm run deploy
```

## Tests

```bash
pnpm test              # Vitest unit + component tests
pnpm run backend:test  # Backend unit tests
pnpm run test:e2e      # Playwright browser tests
```

## Production readiness

```bash
pnpm run check:prod   # build, then verify dist artifacts, SEO metadata, security config and bundled safeguards
pnpm run check:live   # verify the deployed site: headers, metadata, assets and MIME types
pnpm run lighthouse   # Lighthouse audit of https://pad.bryanalvarado.com/ → lighthouse-report.html
```

## Deploy

Backend Worker (Durable Objects + Hono API):

```bash
pnpm run backend:deploy
```

Cloudflare Pages (`pad` → `https://pad.bryanalvarado.com`):

```bash
pnpm run deploy:cf
```

### Robot check (Cloudflare Turnstile)

Creating a pad requires passing Cloudflare Turnstile. `functions/api/pads/[[path]].ts` validates the token against `https://challenges.cloudflare.com/turnstile/v0/siteverify` using the Pages secret `TURNSTILE_SECRET` before forwarding `POST /api/pads` to the private `BACKEND` Worker (`pad-api`).

- Site key (public): `VITE_TURNSTILE_SITE_KEY` in `.env`.
- Pages secret: `TURNSTILE_SECRET` (`wrangler pages secret put TURNSTILE_SECRET --project-name pad`).
