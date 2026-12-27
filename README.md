# Pad

A simple shared notepad. Built with React + Vite, backed by Firebase Realtime Database, Auth and App Check.

## Develop

```bash
pnpm install
pnpm run dev
```

Copy `.env.example` to `.env` and fill in the Firebase / reCAPTCHA values.

## Editor features

- **Fonts** — ten web-safe font stacks (Arial, Georgia, Verdana, Times, Courier, …). The choice applies to the whole pad and is saved with it.
- **Markdown** — the *Markdown* toggle switches between the rich editor and a raw Markdown source editor, converting content both ways. Inside Markdown mode, **Write / Preview** switches between the source and a sanitized rendered preview.
- **Sheets** — choose *Pad* or *Sheet* when creating, or toggle **Sheet** in the editor later. Sheets are synced cell-by-cell like pads and support `SUM`, `AVERAGE`, `MIN`, `MAX`, `COUNT`, arithmetic (`+ - * /`), cell references and ranges (`A1:B5`), with spreadsheet-style errors (`#DIV/0!`, `#CYCLE!`, …). Switching modes preserves content: pad lines seed column A, and sheet values become readable pad text.
- **PDF** — full PDF workspace (editing, annotations, forms, signatures & certificates, OCR, redaction, organize/split/combine/compare, Word/Excel/PowerPoint/HTML/image export, compression, flatten, password protection, accessibility & PDF/A) backed by **Cloudflare R2** (`PDF_BUCKET` → `pad-files`) via `functions/api/pdf.ts`.
- **Workspace Suite (46 native React + TypeScript apps)** — built 100% natively in `src/apps/` with Tailwind CSS v4, shadcn/ui, Lucide icons, lazy code-splitting, local-first persistence, and optional cloud sync via our Hono + Better Auth + NeonDB backend: Office (`notes`, `records`), Collaboration (`meetings`, `teamchat`, `email`, `contacts`, `calendar`, `signatures`), Creative Tools (`photo-studio`, `video-studio`, `vector-studio`, `audio-studio`, `music-studio`, `3d`), Engineering (`cad`, `parametric`, `circuits`, `building-design`), Productivity (`tasks`, `projects`, `wiki`, `time-tracking`, `survey`), Finance (`accounting`, `invoicing`, `expense`, `cap-table`), Business (`crm`, `help-desk`, `contracts`, `pos`, `inventory`, `assets`, `hiring`, `shifts`, `childcare`, `field-service`, `legal`, `fleet`, `property-management`), Developer Tools (`api-client`), and Games (`chess`, `backgammon`, `checkers`, `solitaire`, `sudoku`).

## Backend (Hono + Better Auth + NeonDB + Wrangler)

The `backend/` workspace is a Cloudflare Worker built with **Hono**, **Better Auth**, **Drizzle ORM**, **Neon PostgreSQL**, and **Cloudflare R2** (`STORAGE_BUCKET` → `pad-files`, strictly for user-uploaded files).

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

In Cloudflare Pages (`pad`), bind the deployed `pad-api` Worker as a Service Binding named `BACKEND` (or set `BACKEND_URL` to your Worker URL) so `/api/auth/*`, `/api/workspace/*`, and `/api/health` proxy seamlessly on the same origin.

## Tests

```bash
pnpm test          # Vitest unit + component tests (TDD coverage for fonts, markdown, formulas, sheets)
pnpm run test:e2e  # Playwright browser tests against a local harness + the live home page
```

## Production readiness

```bash
pnpm run check:prod   # build, then verify dist artifacts, SEO metadata, security config and bundled safeguards
pnpm run check:live   # verify the deployed site: headers, metadata, assets and MIME types
pnpm run lighthouse   # Lighthouse audit of https://pad.bryanalvarado.com/ → lighthouse-report.html
```

`check:prod` and `check:live` exit non-zero on any failure, so they can be used in CI.

### Lighthouse notes

Current scores: **Performance 100 · Accessibility 100 · Best Practices 73 · SEO 100**.

The remaining Best Practices deductions are all inherent to Firebase App Check with reCAPTCHA Enterprise, not app defects:

- `errors-in-console` — headless Chrome cannot obtain a valid reCAPTCHA token, so the App Check token exchange returns 403 during automated audits. The API key has no domain restriction and `pad.bryanalvarado.com` is in the reCAPTCHA key's allowed domains, so real browsers are unaffected.
- `third-party-cookies` / `inspector-issues` — reCAPTCHA sets its own `_GRECAPTCHA` cookie. Removing it would mean removing App Check.

## Deploy

Firebase (hosting + database rules):

```bash
pnpm run build
firebase deploy --only hosting,database --project pad-note
```

Cloudflare Pages (free static hosting, direct upload — no Git connection needed):

```bash
pnpm run deploy:cf
```

The project is `pad` (`https://pad-anl.pages.dev`). `public/_redirects` keeps client-side
routes working, and `public/_headers` carries the same security headers as Firebase Hosting.
The only server code is `functions/api/verify.ts` (see below) — Firebase Auth, Database and App Check still run on
Firebase, so `pad-anl.pages.dev` had to be added to the reCAPTCHA key's allowed domains and
to Firebase Auth → Settings → Authorized domains.

### Robot check (Cloudflare Turnstile)

Creating a pad requires passing Turnstile. `functions/api/verify.ts` validates the token and re-issues
the session with a `human` claim; `database.rules.json` rejects creations without one from the last 2 minutes.

- Site key (public): `VITE_TURNSTILE_SITE_KEY` in `.env`.
- Pages secrets: `TURNSTILE_SECRET` (widget secret) and `FIREBASE_SIGNER` (JSON key of the role-less
  `turnstile-signer` service account). Set with `wrangler pages secret put <name> --project-name pad`.
- New domains must be added to the `pad` Turnstile widget and to the reCAPTCHA Enterprise key (App Check). Deploy the app before the rules.
