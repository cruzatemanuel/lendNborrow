# lendNborrow

A peer-to-peer item lending and borrowing web application for BatStateU Alangilan students. Students verify their institutional identity using their official university GSuite account (`@g.batstate-u.edu.ph`). Verified students can list academic tools and equipment, filter listings by category and college, request to borrow items, manage campus handovers, track returns, and view personal and campus lending analytics.

🔗 Live (Cloudflare Workers): https://lendnborrow.emanuelcruzat.workers.dev/

---

## Stack & Architecture

- **Frontend:** React 19 + TypeScript + Vite SPA in `client/` (`react-router-dom`, `chart.js` + `react-chartjs-2`). Compiled to `client/dist/` for production serving.
- **Backend (Primary — Cloudflare Workers):** TypeScript + Hono 5 API in `worker/`, deployed via Cloudflare CLI (`cf` + `cloudflare.config.ts`) with Workers Static Assets serving `client/dist/` on the same origin (`aws:ap-southeast-1` placement near Singapore Supabase, Logs + Traces observability enabled).
- **Backend (Local / Express Fallback):** Node.js + Express REST API in `server/` (serves `/api/*` and `client/dist/`).
- **Database & Auth:** Supabase Postgres, Supabase Auth (institutional email verification), and Supabase Storage (`item-images`).
- **Visualizations:** Chart.js (`react-chartjs-2`) for dashboard analytics (**Top Items by Category** and **Borrowing Activity by College**).
- **Security:** HttpOnly cookies for session storage; service-role key kept server-side; strict `@g.batstate-u.edu.ph` domain validation.

The browser communicates exclusively with Express at `/api`. It never talks directly to Supabase and holds no API secrets.

---

## Project Structure

```text
lendNborrow/
├── client/                  # Vite + React + TypeScript SPA workspace
│   ├── public/              # Static assets (logo, favicon)
│   └── src/
│       ├── api/             # Typed fetch wrappers for /api/*
│       ├── components/      # Shared UI shell, Sidebar, cards, badges
│       ├── context/         # AuthContext, ModalContext, ToastContext
│       ├── pages/           # Route pages (Home, Browse, ItemDetail, Dashboard, etc.)
│       └── __tests__/       # Vitest + React Testing Library test suites
├── worker/                  # Cloudflare Workers + Hono TypeScript API
│   └── src/                 # App entrypoint, routes, middleware, services, config, tests
├── server/                  # Legacy Express REST API fallback
│   ├── scripts/             # Smoke test, bucket setup, SPA cutover verifier
│   └── src/                 # Express entrypoint, routes, middleware, services, config
├── supabase/                # SQL migrations and cleanup_demo_data.sql
├── cloudflare.config.ts     # Cloudflare Workers config (placement, observability, SPA assets)
├── package.json             # Root orchestration scripts (build, dev, cf, test, verify)
└── SETUP_CHECKLIST.md       # Manual Supabase & environment configuration checklist
```

---

## Setup & Manual Configuration

All manual configuration steps (Supabase project setup, email whitelist, storage bucket, database migrations, and environment variables) are documented in:

- **[SETUP_CHECKLIST.md](SETUP_CHECKLIST.md)**

---

## Quick Start Guide

### 1. Install Dependencies

```bash
npm install
npm --prefix client install
npm --prefix worker install
npm --prefix server install
```

### 2. Configure Environment

Copy `server/.env.example` to `server/.env` and supply your Supabase credentials:

```bash
cp server/.env.example server/.env
```

### 3. Apply Database Migrations

In your Supabase SQL Editor, run:

1. `supabase/migrations/001_initial_schema.sql`
2. `supabase/migrations/002_functions.sql`
3. `supabase/migrations/003_add_item_liability.sql`
4. `supabase/migrations/004_add_item_facebook_url.sql`

If your database previously contained test or seeded demo rows, run `supabase/cleanup_demo_data.sql` in the Supabase SQL Editor to remove them cleanly without affecting schema constraints or RLS policies.

### 4. Build & Start the Application

For production-like serving (Express serves both `/api/*` and the built `client/dist/` SPA):

```bash
npm run build
npm start
```

Open your browser to: **`http://localhost:3000`**

For local frontend + backend development with Vite HMR (proxies `/api` to Express on port `3000`):

```bash
# Run both Express (watch mode) and Vite dev server together:
npm run dev

# Or run them in separate terminals:
npm run dev:server
npm run dev:client
```

In development mode, open **`http://localhost:5173`**.

---

## Cloudflare Workers Deployment (`cf` CLI)

```bash
# Generate Cloudflare Worker binding types (required before worker typecheck on a fresh clone)
npm run types:cf

# Run local Cloudflare Worker + built React SPA dev server
npm run dev:cf

# Build React SPA + Cloudflare Worker bundle (.cloudflare/output/)
npm run build:cf

# Deploy to Cloudflare Workers (sign in once via `npx cf auth login`)
npm run deploy:cf
```

> **Supabase Auth Redirect URLs:** In Supabase Dashboard → **Authentication → URL Configuration → Redirect URLs**, include your Cloudflare Workers origin:
> - `https://lendnborrow.emanuelcruzat.workers.dev/signin.html`
> - `https://lendnborrow.emanuelcruzat.workers.dev/auth-callback.html`

Runtime secrets (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) are uploaded as Cloudflare Worker secrets (`--secrets-file` or Cloudflare Dashboard) and never stored in `cloudflare.config.ts` or Git.

---

## Verification & Testing

```bash
# Worker API unit & route test suite (Vitest)
npm run test:worker

# Worker TypeScript type-check (run `npm run types:cf` first on a fresh clone)
npm --prefix worker run typecheck

# Frontend unit & flow test suite (Vitest)
npm run test:client

# Type-check & production SPA bundle (outputs client/dist/)
npm run build

# SPA cutover & static-boundary verification (Express fallback, requires built client/dist/)
npm run verify:spa

# Backend API smoke checks (against a running server)
npm run smoke
```

---

## Routes & Core Student Workflow

Clean SPA routes are primary, and legacy `.html` URLs (such as `/browse.html`, `/item.html?id=...`, `/listing-form.html`, `/my-listings.html`, `/my-borrows.html`, and `/return.html?id=...`) remain supported via automatic client-side redirects.

1. **Registration & Verification:** Register on `/signup` with an official BatStateU GSuite email (`@g.batstate-u.edu.ph`) and confirm via the verification link sent to your inbox (`/auth-callback`, `/signin?confirmed=1`).
2. **Catalog Browsing:** Search and filter items by keyword, category, college, and availability on `/browse`.
3. **List an Item:** Post calculators, drafting tools, lab gear, or books on `/listings/new` (or edit on `/listings/:id/edit`) with a photo, maximum borrow duration, and campus pickup location.
4. **Borrow Request:** Request to borrow an available item on `/items/:id` with pickup and return dates.
5. **Owner Review & Mutual Exclusion:** Review incoming requests on `/my-listings`. Approving one request automatically declines competing pending requests for that item.
6. **Campus Handover:** Confirm physical pickup (`status: borrowing`), which marks the item as `borrowed`.
7. **Return Submission & Confirmation:** The borrower submits a return on `/my-borrows` (`status: return_submitted`), and the owner confirms the returned item's condition on `/returns/:id` (`status: returned`), restoring the item to `available`.
8. **Student Dashboard:** View personal summary cards, recent borrowing history, activity feed, and the two live campus charts (**Top Items by Category** and **Borrowing Activity by College**) on `/dashboard`.
