# lendNborrow — Complete System Architecture & Technical Guide

> **System Summary:** **lendNborrow** is a peer-to-peer campus item lending and borrowing web application built for **Batangas State University — The National Engineering University (Alangilan Campus)**. Students verify their institutional identity automatically using their official university GSuite email (`@g.batstate-u.edu.ph`), list academic tools and equipment, request to borrow items from peers, coordinate physical campus handovers and returns, and track personal and college-wide lending analytics.

---

## Table of Contents

1. [System Design Philosophy](#1-system-design-philosophy)
2. [High-Level Architecture & Layers](#2-high-level-architecture--layers)
3. [Directory & Component Map](#3-directory--component-map)
4. [Layer 1: Frontend Pages & Design System](#4-layer-1-frontend-pages--design-system)
5. [Layer 2: Frontend Client Services & UI Shell](#5-layer-2-frontend-client-services--ui-shell)
6. [Layer 3: Backend Express API & Middleware](#6-layer-3-backend-express-api--middleware)
7. [Layer 4: Backend Runtime Config, Services & Scripts](#7-layer-4-backend-runtime-config-services--scripts)
8. [Layer 5: Database Schema, Storage & SQL Functions](#8-layer-5-database-schema-storage--sql-functions)
9. [End-to-End Data Flows & State Machines](#9-end-to-end-data-flows--state-machines)
10. [Security Controls, Patterns & Resilience Idioms](#10-security-controls-patterns--resilience-idioms)

---

## 1. System Design Philosophy

lendNborrow is intentionally structured as a **single-origin, zero-build-step full-stack web system** so it is transparent, secure, and straightforward to deploy and maintain:

- **Zero Secrets in the Browser:** The browser never imports the Supabase SDK and holds no API keys. [`js/config.js`](../js/config.js) exports only `API_BASE = '/api'`. Every database query, authentication handshake, and storage upload goes through the Express server.
- **Single-Origin Deployment:** One Node.js + Express process (`server/src/app.js`) serves both the static multi-page frontend (`/*.html`, `/css/*`, `/js/*`, `/assets/*`) and the JSON REST API (`/api/*`). Because frontend and API share the exact same origin, session tokens travel automatically inside `HttpOnly`, `SameSite=Lax` cookies without CORS complexity or `localStorage` token exposure.
- **Peer-to-Peer Automated Trust:** There are no administrator dashboards or manual ID review queues. Trust is established automatically by restricting registration and OAuth to `@g.batstate-u.edu.ph` addresses, requiring inbox confirmation, and locking core student identity fields (`full_name`, `student_number`) once set.
- **Defense-in-Depth Validation:** Every critical rule (email domain, Alangilan college codes, borrow date ranges, Facebook URL hostnames, damage/liability fee amounts, and request ownership) is validated in client UI forms, enforced in Express route handlers, and backed by PostgreSQL `CHECK` constraints and PL/pgSQL functions.

---

## 2. High-Level Architecture & Layers

The codebase is organized into **five architectural layers** with strict, one-way dependency boundaries:

```mermaid
flowchart TD
    subgraph L1["Layer 1: Frontend Pages & Styling"]
        Pages["14 Static HTML Pages<br/>(index, browse, item, dashboard, etc.)"]
        CSS["Design System CSS<br/>(css/theme.css, css/styles.css)"]
    end

    subgraph L2["Layer 2: Frontend Client Services & UI Shell"]
        Layout["js/layout.js<br/>(Sidebar, Mobile Drawer, Modals, Toasts, Card Glow)"]
        DomainJS["Domain Services<br/>(js/auth.js, js/items.js, js/requests.js, js/analytics.js)"]
        ApiClient["js/api.js + js/config.js<br/>(Single centralized fetch wrapper)"]
    end

    subgraph L3["Layer 3: Backend API & Middleware"]
        ExpressApp["server/src/app.js<br/>(Static Hosting, URL Aliases, Error Handling)"]
        AuthMW["server/src/middleware/auth.js<br/>(requireAuth, requireActiveVerifiedStudent)"]
        Routers["Express Routers<br/>(health, auth, items, requests, analytics)"]
    end

    subgraph L4["Layer 4: Backend Services & Runtime Config"]
        EnvCfg["server/src/config/env.js<br/>(.env loader & placeholder detector)"]
        SupaSvc["server/src/services/supabase.js<br/>(supabaseAnon, supabaseAdmin, requireSupabase)"]
    end

    subgraph L5["Layer 5: Supabase Platform (Postgres, Auth, Storage)"]
        SupaAuth["Supabase Auth<br/>(Email Confirmation & Google OAuth)"]
        SupaDB["Postgres Tables & RLS<br/>(profiles, items, borrow_requests)"]
        SupaRPC["Transactional PL/pgSQL RPCs<br/>(approve_request, confirm_return)"]
        SupaStorage["Supabase Storage<br/>(Public bucket: item-images)"]
    end

    Pages --> CSS
    Pages --> Layout
    Pages --> DomainJS
    Layout --> DomainJS
    DomainJS --> ApiClient
    ApiClient -- "HTTP /api/* + HttpOnly Cookie" --> ExpressApp
    ExpressApp --> Routers
    Routers --> AuthMW
    AuthMW --> SupaSvc
    Routers --> SupaSvc
    SupaSvc --> EnvCfg
    SupaSvc --> SupaAuth
    SupaSvc --> SupaDB
    SupaSvc --> SupaRPC
    SupaSvc --> SupaStorage
```

### Why `js/*.js` and `server/src/routes/*.js` Share Domain Names

Files like `js/items.js` and `server/src/routes/items.js` are **paired client/server counterparts**, not duplicates:
- **Browser modules (`js/*`)** build URLs/payloads, call `js/api.js`, and safely construct DOM elements using `document.createElement` and `textContent`.
- **Server modules (`server/src/routes/*`)** authenticate requests, enforce ownership and business rules, upload binary buffers via Multer, and query Supabase using server-only credentials.

---

## 3. Directory & Component Map

```text
lendNborrow/
├── index.html                  # Public landing page, live catalog preview & team showcase
├── browse.html                 # Searchable, filterable, paginated campus item catalog
├── item.html                   # Single item detail, liability/FB links & borrow request form
├── listing-form.html           # Create / edit item listing form (photo, liability, FB link)
├── my-listings.html            # Lender hub: manage own items & review incoming requests
├── my-borrows.html             # Borrower hub: track outgoing requests & initiate returns
├── return.html                 # Owner return inspection & condition confirmation page
├── dashboard.html              # Personal stats, activity feed, history & Chart.js campus charts
├── profile.html                # Student profile & verification status management
├── signin.html                 # BatStateU GSuite login + optional Google OAuth entry
├── signup.html                 # Registration form enforcing @g.batstate-u.edu.ph
├── check-email.html            # Post-signup inbox confirmation instructions
├── auth-callback.html          # OAuth redirect handler exchanging token for HttpOnly cookie
├── 404.html                    # Branded fallback page for unknown routes
├── css/
│   ├── theme.css               # Design tokens: Coolvetica/DM Sans/IBM Plex Mono, maroon/gold palette
│   └── styles.css              # Responsive layouts, sidebar drawer, cards, 3D tilt & badges
├── js/
│   ├── config.js               # Exports API_BASE = '/api'
│   ├── api.js                  # Sole frontend fetch() wrapper with 401 redirect handling
│   ├── auth.js                 # Session state cache & auth API wrappers
│   ├── items.js                # Item CRUD wrappers, Peso/FB validators & XSS-safe card builder
│   ├── requests.js             # Borrow lifecycle API wrappers & status badge builder
│   ├── analytics.js            # Personal stat renderers & Chart.js doughnut/bar initializers
│   └── layout.js               # Persistent sidebar, mobile popover drawer, modals, toasts & glow
├── server/
│   ├── package.json            # Express, @supabase/supabase-js, cookie-parser, dotenv, multer
│   ├── .env.example            # Template for server-side environment variables
│   ├── scripts/
│   │   ├── configure-bucket.js # Creates/updates Supabase 'item-images' bucket (5 MB, JPEG/PNG/WebP)
│   │   └── smoke-test.js       # End-to-end automated API & lifecycle verification script
│   └── src/
│       ├── app.js              # Express entry point, middleware pipeline & static file server
│       ├── config/env.js       # Environment loader & placeholder credential guard
│       ├── services/supabase.js# Initializes supabaseAdmin & supabaseAnon + requireSupabase guard
│       ├── middleware/auth.js  # requireAuth & requireActiveVerifiedStudent guards
│       └── routes/
│           ├── health.js       # GET /api/health connectivity probe
│           ├── auth.js         # /api/auth/* registration, login, logout, profile & Google OAuth
│           ├── items.js        # /api/items/* catalog search, Multer upload, CRUD & normalization
│           ├── requests.js     # /api/requests/* state machine transitions & RPC invocation
│           └── analytics.js    # /api/analytics/me & /api/analytics/community aggregations
└── supabase/
    ├── cleanup_demo_data.sql   # Utility script to purge test/smoke accounts & items safely
    └── migrations/
        ├── 001_initial_schema.sql       # Tables, CHECK constraints, indexes, RLS & bucket seed
        ├── 002_functions.sql            # PL/pgSQL approve_request & confirm_return functions
        ├── 003_add_item_liability.sql   # Adds has_liability, liability_amount, liability_terms
        └── 004_add_item_facebook_url.sql# Adds optional HTTP(S) facebook_url column to items
```

---

## 4. Layer 1: Frontend Pages & Design System

Instead of a single-page framework (like React or Vue), the UI consists of **14 focused HTML entry pages** styled by a shared CSS token system. Each HTML page contains semantic markup and an inline `<script type="module">` controller that coordinates the shared ES modules in `js/`.

### Page Responsibilities by Functional Group

| Group | Page | Purpose & Key Behaviour |
| :--- | :--- | :--- |
| **Public & Discovery** | `index.html` | Landing page explaining how lendNborrow works, rendering live recent items from `GET /api/items`, and showcasing the student engineering team. |
| | `browse.html` | Full catalog with keyword search (`q`), category filter, Alangilan college filter (`CICS`, `COE`, `CET`, `CAFAD`), status filter, sort selector (`newest`, `oldest`, `title_asc`), and pagination. |
| | `item.html` | Displays item photo, category/status badges, owner details, optional Facebook contact button, optional Damage/Liability Compensation callout, and the date-validated borrow request form (or an "Edit Listing" shortcut if viewed by the owner). |
| | `404.html` | Served by Express for any unmatched non-API route. |
| **Auth & Onboarding** | `signup.html` | Collects `@g.batstate-u.edu.ph` email, password, full name, SR-Code (`student_number`), college, and contact details; validates inputs before calling `POST /api/auth/register`. |
| | `check-email.html` | Shown immediately after registration to guide the student to confirm their university GSuite inbox link. |
| | `signin.html` | Email/password sign-in, `?confirmed=1` verification banner, `?redirect=` post-login return navigation, and dynamically toggled Google OAuth button (`GET /api/auth/config`). |
| | `auth-callback.html` | Parses the `#access_token` hash fragment returned by Supabase Google OAuth and posts it to `POST /api/auth/google/session` to set the server `HttpOnly` cookie. |
| **Lending & Borrowing** | `listing-form.html` | Dual-mode form: creates a new listing (`POST /api/items`) or edits an existing listing (`?id=...` via `PATCH /api/items/:id`) using `FormData` for image upload, optional Facebook link, and animated Damage/Liability Compensation switch. |
| | `my-listings.html` | **Lender workspace:** upper section lists the student's own items (edit, toggle availability, delete); lower section lists incoming borrow requests (approve, reject with modal prompt, confirm pickup, or navigate to `return.html`). |
| | `my-borrows.html` | **Borrower workspace:** displays all outgoing requests with status badges, rejection reasons, lender contact details, cancel button (when `pending`), and "Return Item" modal prompt (when `borrowing`). |
| | `return.html` | **Owner return confirmation:** loads `GET /api/requests/:id`, verifies caller is the item owner, displays borrower's return notes, lets owner record returned condition (`Like New`, `Good`, `Fair`, `Damaged`), and triggers `POST /api/requests/:id/confirm-return`. |
| **Dashboard & Account** | `dashboard.html` | Renders 4 interactive 3D-tilting stat cards, two live Chart.js campus visualizations (**Top Items by Category** doughnut chart and **Borrowing Activity by College** bar chart), a personal borrowing history table, and a 10-event activity timeline. |
| | `profile.html` | Displays institutional verification badge and read-only locked identity fields (`email`, `full_name`, `student_number` once set) while allowing updates to `college` and `contact`. |

### Styling Architecture (`css/theme.css` & `css/styles.css`)

- **[`css/theme.css`](../css/theme.css)** defines CSS custom properties (`:root` variables): custom `Coolvetica` display typography paired with `DM Sans` body text and `IBM Plex Mono` metadata/ticks, collegiate maroon (`#7A1C24` / `#8B1E24`) and warm amber/gold (`#D97706`) accents, charcoal sidebar tokens, and elevation shadows.
- **[`css/styles.css`](../css/styles.css)** implements the persistent desktop sidebar + mobile swipeable popover drawer, responsive card grids, category-specific badge colors (`.badge-category[data-category="..."]`), accessible toggle switches, and CSS-variable-driven radial hover spotlights (`--mouse-x`, `--mouse-y`) and 3D card perspective transforms (`--rotate-x`, `--rotate-y`).

---

## 5. Layer 2: Frontend Client Services & UI Shell

All browser JavaScript lives in `js/` as native ES modules:

1. **[`js/config.js`](../js/config.js)**
   - Exports `export const API_BASE = '/api';`. Holds zero credentials.
2. **[`js/api.js`](../js/api.js) — Centralized HTTP Transport**
   - The **only file in the frontend** that calls `window.fetch()`.
   - Automatically attaches `credentials: 'same-origin'` so the browser sends the `HttpOnly` `access_token` cookie on every API call.
   - Detects `FormData` bodies (leaving `Content-Type` unset so the browser injects the multipart boundary) vs. plain objects (serializing to `application/json`).
   - Intercepts `401 Unauthorized` responses on protected pages and redirects the user cleanly to `/signin.html?redirect=<current-url>` unless `skipAuthRedirect: true` is passed.
3. **[`js/auth.js`](../js/auth.js) — Session & Profile State**
   - Wraps `/api/auth/*` endpoints and caches `currentUser` in memory per page load so `initLayout()` and page scripts can call `getMe()` without redundant network round-trips.
4. **[`js/items.js`](../js/items.js) — Catalog Client, Validators & Safe Card Renderer**
   - Wraps `/api/items/*` endpoints (`getItems`, `getItem`, `getMyItems`, `createItem`, `updateItem`, `deleteItem`, `toggleAvailability`).
   - Provides client-side helpers: `formatPesoAmount()` (`₱1,250.00`), `hasItemLiability()`, `validateFacebookProfileUrl()`, and `getSafeFacebookUrl()`.
   - `createItemCardElement(item)` constructs item cards purely with `document.createElement()` and `.textContent` — preventing Cross-Site Scripting (XSS) from user-supplied titles, descriptions, or liability terms.
5. **[`js/requests.js`](../js/requests.js) — Borrow Lifecycle Client**
   - Exposes one function per lifecycle transition (`createRequest`, `approveRequest`, `rejectRequest`, `cancelRequest`, `confirmPickup`, `submitReturn`, `confirmReturn`) plus `createStatusBadge(status)`.
6. **[`js/analytics.js`](../js/analytics.js) — Dashboard Renderers & Chart.js Integration**
   - Maps category names and Alangilan colleges (`CICS`, `COE`, `CET`, `CAFAD`) to deterministic color palettes matching the CSS category badges.
   - Renders the 4 summary cards (`renderStatCards`), recent activity feed (`renderActivityFeed`), and destroys/re-initializes the Chart.js doughnut and bar charts (`initCommunityCharts`) with graceful empty states when zero records exist.
7. **[`js/layout.js`](../js/layout.js) — Shared Application Shell & Micro-Interactions**
   - `initLayout()` injects the skip-to-content accessibility link, the BatStateU Alangilan campus top banner, the persistent left sidebar (Main Menu: *Dashboard*, *Browse Catalog*, *My Listings*, *My Borrowed Items*; Quick Action: *List an Item*; Account: *Profile* + live user card / Sign Out), and the mobile top header.
   - Implements a native HTML Popover (`popover="manual"`) + `IntersectionObserver` swipe-to-close mobile drawer (`<= 768px`) that marks background content `inert` and restores keyboard focus on close.
   - Provides `showToast()` for non-blocking status feedback and `showModal()` as an accessible replacement for `window.confirm()` and `window.prompt()`.
   - `initCardGlow()` uses a `MutationObserver` and `requestAnimationFrame` pointer tracking to bind radial hover glow (`[data-glow-card]`) and 3D tilt (`[data-tilt-card]`) while respecting `prefers-reduced-motion` and touch devices.

---

## 6. Layer 3: Backend Express API & Middleware

### Express Application Entry (`server/src/app.js`)

[`server/src/app.js`](../server/src/app.js) wires the HTTP pipeline in a deliberate order:
1. **Body & Cookie Parsers:** `express.json()`, `express.urlencoded({ extended: true })`, and `cookieParser(COOKIE_SECRET)`.
2. **REST API Routers:** Mounted under `/api/health`, `/api/auth`, `/api/items`, `/api/requests`, and `/api/analytics`.
3. **Static File Server:** `express.static(rootDir, { extensions: ['html'] })` serves the repository root so both `/browse.html` and `/browse` work cleanly.
4. **Compatibility Redirects:** Friendly URLs (`/login` → `/signin.html`, `/register` → `/signup.html`, `/add-item.html` → `/listing-form.html`, `/incoming-requests.html` → `/my-listings.html`, `/my-requests.html` → `/my-borrows.html`).
5. **Fallback & Error Handling:** Unmatched `/api/*` requests receive a JSON `404`; unmatched browser routes receive `404.html`; uncaught errors hit the global JSON error middleware.

### Authentication & Verification Middleware (`server/src/middleware/auth.js`)

Protected endpoints compose up to three middlewares in sequence (`requireSupabase` → `requireAuth` → `requireActiveVerifiedStudent`):

1. **`requireSupabase`** (`server/src/services/supabase.js`): Returns `503 Service Unavailable` with a clear list of missing `.env` variables if Supabase credentials are not configured yet.
2. **`requireAuth`**: Reads the JWT from `req.cookies.access_token` (or `Authorization: Bearer <token>`), verifies it live against Supabase Auth via `supabaseAdmin.auth.getUser(token)`, fetches the student's row from `public.profiles`, and attaches `req.user` and `req.profile`.
3. **`requireActiveVerifiedStudent`**: Blocks listing creation and borrow requests unless:
   - `req.profile.verification_status === 'active'` (returns `403 UNVERIFIED_ACCOUNT` otherwise), and
   - `full_name`, `student_number`, and `college` are non-empty (returns `403 INCOMPLETE_PROFILE` otherwise — e.g., right after a first-time Google OAuth login before the student fills in their SR-Code and college).

### Complete REST API Reference

| Method & Endpoint | Auth Guard | Summary |
| :--- | :--- | :--- |
| `GET /api/health` | Public | Probes `public.profiles` (`LIMIT 1`) to verify live Supabase connectivity (`200` vs `503`). |
| `GET /api/auth/config` | Public | Returns `{ googleAuthEnabled, allowedEmailDomain }` so sign-in/up pages adapt dynamically. |
| `POST /api/auth/register` | Public | Enforces `@g.batstate-u.edu.ph` regex and Alangilan college (`CICS`, `COE`, `CET`, `CAFAD`), signs up user via `supabaseAnon.auth.signUp`, and upserts `profiles` with `verification_status: 'pending'`. Rolls back the auth user if profile creation fails. |
| `POST /api/auth/login` | Public | Authenticates via `signInWithPassword`, auto-upgrades `verification_status` from `'pending'` to `'active'` once `email_confirmed_at` is present, and sets the `HttpOnly` `access_token` cookie. |
| `POST /api/auth/logout` | Public | Clears the `access_token` cookie. |
| `GET /api/auth/me` | `requireAuth` | Returns the authenticated student's `profiles` record. |
| `PATCH /api/auth/profile` | `requireAuth` | Updates `college`, `contact`, and `avatar_url`; only allows setting `full_name` and `student_number` if currently blank (preventing identity spoofing after onboarding). |
| `GET /api/auth/google/start` | Public | When `GOOGLE_AUTH_ENABLED=true`, generates a Supabase Google OAuth URL restricted with `hd=g.batstate-u.edu.ph`. |
| `POST /api/auth/google/session` | Public | Verifies the OAuth `access_token`; if the Google email does **not** match `@g.batstate-u.edu.ph`, immediately **deletes** the unauthorized Supabase Auth user and returns `403`. Otherwise ensures an `'active'` profile exists and sets the session cookie. |
| `GET /api/items` | Public | Searches (`title`/`description` `ILIKE`), filters (`category`, `status`, `owner.college`), sorts (`newest`, `oldest`, `title_asc`), and paginates catalog items. |
| `GET /api/items/mine` | `requireAuth` | Lists all items owned by the signed-in student. |
| `GET /api/items/:id` | Public | Fetches a single item joined with its owner's profile (`full_name`, `college`, `campus`, `contact`). |
| `POST /api/items` | `ActiveVerified` | Accepts `multipart/form-data` (`upload.single('image')`, max 5 MB JPEG/PNG/WebP), validates liability & Facebook link fields, uploads image to Supabase Storage, and inserts into `public.items`. |
| `PATCH` / `PUT /api/items/:id` | `requireAuth` | Owner-only update of item metadata, photo, liability settings, Facebook URL, or availability (blocked from changing status while `borrowed`). |
| `PATCH /api/items/:id/availability` | `requireAuth` | Owner-only quick toggle between `'available'` and `'unavailable'` (blocked while `'borrowed'`). |
| `DELETE /api/items/:id` | `requireAuth` | Owner-only deletion; blocked (`400`) if any `'approved'` or `'borrowing'` request exists for the item. |
| `GET /api/requests/incoming` | `requireAuth` | Returns all borrow requests targeting items owned by the current student. |
| `GET /api/requests/mine` | `requireAuth` | Returns all borrow requests submitted by the current student as borrower. |
| `GET /api/requests/:id` | `requireAuth` | Returns full request, item, borrower, and owner details; restricted (`403`) to either the borrower or item owner. |
| `POST /api/requests` | `ActiveVerified` | Creates a `'pending'` borrow request after checking: not own item, item is `'available'`, `start_date >= today`, `due_date >= start_date`, inclusive day span `<= item.max_borrow_days`, and no duplicate pending request by the same borrower. |
| `POST /api/requests/:id/approve` | `requireAuth` | Owner approves a `'pending'` request; invokes `approve_request` SQL RPC to atomically approve it and auto-reject competing pending requests. |
| `POST /api/requests/:id/reject` | `requireAuth` | Owner declines a `'pending'` request with a mandatory `reason`. |
| `POST /api/requests/:id/cancel` | `requireAuth` | Borrower cancels their own `'pending'` request. |
| `POST /api/requests/:id/pickup` | `requireAuth` | Owner confirms physical handover: moves request `'approved'` → `'borrowing'` (`picked_up_at`) and item `'available'` → `'borrowed'`. |
| `POST /api/requests/:id/return` | `requireAuth` | Borrower submits return: moves request `'borrowing'` → `'return_submitted'` (`return_submitted_at`) with optional `condition_note`. |
| `POST /api/requests/:id/confirm-return` | `requireAuth` | Owner confirms return receipt: invokes `confirm_return` SQL RPC to move request → `'returned'` (`returned_at`, `return_condition`) and restore item → `'available'`. |
| `GET /api/analytics/me` | `requireAuth` | Aggregates the 4 personal KPI counts (`activeListings`, `itemsBorrowing`, `pendingRequests`, `completedReturns`), latest 10 activity events, and latest 20 borrower history rows. |
| `GET /api/analytics/community` | Public | Aggregates campus-wide item counts by category (`topCategories`) and borrow request counts across `CICS`, `COE`, `CET`, and `CAFAD` (`collegeActivity`). |

---

## 7. Layer 4: Backend Runtime Config, Services & Scripts

### Environment Loader (`server/src/config/env.js`)

- Searches `server/.env` first, then repository root `.env`, then process environment variables (such as Render production env vars).
- Runs `isPlaceholder()` against `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`. If any variable is empty or still holds a template value (`YOUR_...`, `CHANGE_ME_...`, `https://your-project-ref.supabase.co`), `isSupabaseConfigured` is set to `false` and the server boots in **unconfigured mode** — serving static HTML/CSS/JS cleanly while returning structured `503` JSON responses on database routes instead of crashing on startup.

### Dual Supabase Client Pattern (`server/src/services/supabase.js`)

The backend initializes **two distinct stateless Supabase clients** (`autoRefreshToken: false`, `persistSession: false`):
1. **`supabaseAnon`** (uses `SUPABASE_ANON_KEY`): Used strictly for user-facing auth flows (`signUp`, `signInWithPassword`, `signInWithOAuth`) so Supabase triggers standard confirmation emails and user auth lifecycles.
2. **`supabaseAdmin`** (uses `SUPABASE_SERVICE_ROLE_KEY`): Used by Express route handlers after `requireAuth` and explicit server-side ownership checks pass. Because RLS has no public policies, only `supabaseAdmin` can read/write `profiles`, `items`, `borrow_requests`, and `item-images` storage objects.

### Operational Scripts (`server/scripts/`)

- **[`server/scripts/configure-bucket.js`](../server/scripts/configure-bucket.js)** (`npm --prefix server run configure-bucket`): Idempotently creates or updates the `item-images` bucket in Supabase Storage with `public: true`, a `5 MB` file size limit, and allowed MIME types `image/jpeg`, `image/png`, and `image/webp`.
- **[`server/scripts/smoke-test.js`](../server/scripts/smoke-test.js)** (`npm --prefix server run smoke`): Automated verification runner that checks `/api/health`, verifies non-BatStateU email rejection (`external.user@gmail.com` → `400`), validates `/api/items` pagination and `/api/analytics/community` schema, and — when `TEST_OWNER_EMAIL`, `TEST_BORROWER_EMAIL`, and `TEST_USER_PASSWORD` are supplied — executes a complete two-account create → request → approve → pickup → return → confirm-return → delete lifecycle test.

---

## 8. Layer 5: Database Schema, Storage & SQL Functions

### Entity-Relationship Diagram

```mermaid
erDiagram
    AUTH_USERS ||--|| PROFILES : "1:1 cascade (id)"
    PROFILES ||--o{ ITEMS : "owns (owner_id)"
    ITEMS ||--o{ BORROW_REQUESTS : "requested for (item_id)"
    PROFILES ||--o{ BORROW_REQUESTS : "borrows (borrower_id)"
    PROFILES ||--o{ BORROW_REQUESTS : "lends (owner_id)"

    PROFILES {
        uuid id PK "FK -> auth.users(id)"
        text email "CHECK @g.batstate-u.edu.ph"
        text full_name
        text student_number "BatStateU SR-Code"
        text college "CICS | COE | CET | CAFAD"
        text campus "Default: Alangilan"
        text contact
        text verification_status "pending | active | suspended"
        text avatar_url
        timestamptz created_at
        timestamptz updated_at
    }

    ITEMS {
        uuid id PK
        uuid owner_id FK "-> profiles(id)"
        text title
        text description
        text category
        text condition "Like New | Good | Fair"
        text pickup_location "Default: Alangilan Campus"
        int max_borrow_days "CHECK > 0 (Default: 7)"
        boolean has_liability "Migration 003"
        numeric liability_amount "CHECK > 0 when has_liability"
        text liability_terms "Optional terms"
        text facebook_url "Migration 004: CHECK https?://"
        text image_url "Public URL in item-images bucket"
        text status "available | borrowed | unavailable | lost"
        timestamptz created_at
        timestamptz updated_at
    }

    BORROW_REQUESTS {
        uuid id PK
        uuid item_id FK "-> items(id)"
        uuid borrower_id FK "-> profiles(id)"
        uuid owner_id FK "-> profiles(id)"
        text status "pending | approved | borrowing | return_submitted | returned | rejected | cancelled"
        date start_date
        date due_date "CHECK due_date >= start_date"
        timestamptz picked_up_at
        timestamptz return_submitted_at
        timestamptz returned_at
        text return_condition
        text message
        text rejection_reason
        timestamptz created_at
        timestamptz updated_at
    }
```

### Migrations & Database Features (`supabase/migrations/`)

1. **[`001_initial_schema.sql`](../supabase/migrations/001_initial_schema.sql)**
   - Creates `profiles`, `items`, and `borrow_requests` with domain `CHECK` constraints (`valid_batstateu_email`, `max_borrow_days > 0`, `valid_date_range`, `items_liability_amount_check`, `items_facebook_url_scheme_check`).
   - Adds B-tree indexes on foreign keys, status columns, item categories, and descending `created_at` timestamps for fast catalog pagination and dashboard queries.
   - **Row Level Security (RLS):** Enables RLS on all three tables with **zero public policies**. Even if someone obtained the public `SUPABASE_ANON_KEY`, direct PostgREST queries against tables return nothing; all table access is mediated by Express via `supabaseAdmin`.
   - Seeds the public `item-images` bucket in `storage.buckets`.
2. **[`002_functions.sql`](../supabase/migrations/002_functions.sql)**
   - **`public.approve_request(p_request_id, p_owner_id)`**: `SECURITY DEFINER` PL/pgSQL function that locks the target `borrow_requests` row (`FOR UPDATE`), verifies ownership, `'pending'` request status, and `'available'` item status, marks the chosen request `'approved'`, and **atomically declines all other `'pending'` requests for the same item** (`rejection_reason = 'Another request was approved for this item'`) inside a single database transaction.
   - **`public.confirm_return(p_request_id, p_owner_id, p_condition)`**: `SECURITY DEFINER` PL/pgSQL function that validates owner authority and active loan status (`'return_submitted'` or `'borrowing'`), marks the request `'returned'` with `returned_at = now()`, and restores the item's `status` to `'available'` with the updated `condition` atomically.
3. **[`003_add_item_liability.sql`](../supabase/migrations/003_add_item_liability.sql)**
   - Adds `has_liability`, `liability_amount NUMERIC(10,2)`, and `liability_terms` to `public.items` with the `items_liability_amount_check` constraint guaranteeing `liability_amount` is `NULL` when disabled and `> 0` when enabled.
4. **[`004_add_item_facebook_url.sql`](../supabase/migrations/004_add_item_facebook_url.sql)**
   - Adds optional `facebook_url` to `public.items` with the `items_facebook_url_scheme_check` constraint (`^https?://`).

---

## 9. End-to-End Data Flows & State Machines

### Flow A: Institutional Registration, Verification & Session Lifecycle

```mermaid
sequenceDiagram
    actor Student
    participant UI as Browser (signup / signin)
    participant API as Express (/api/auth)
    participant Auth as Supabase Auth
    participant DB as Postgres (public.profiles)

    Student->>UI: Submit @g.batstate-u.edu.ph form
    UI->>API: POST /api/auth/register
    API->>API: Validate regex & Alangilan college
    API->>Auth: supabaseAnon.auth.signUp()
    Auth-->>Student: Send confirmation email link
    API->>DB: Upsert profile (verification_status = 'pending')
    API-->>UI: 201 Created -> Redirect to check-email.html

    Student->>Auth: Click inbox confirmation link
    Auth-->>UI: Redirect to /signin.html?confirmed=1

    Student->>UI: Sign in with email & password
    UI->>API: POST /api/auth/login
    API->>Auth: signInWithPassword()
    Auth-->>API: user (email_confirmed_at set) + session token
    API->>DB: Upgrade profile verification_status -> 'active'
    API-->>UI: Set-Cookie: access_token (HttpOnly, SameSite=Lax)
```

### Flow B: Item Listing & Image Upload Pipeline

1. **Input (`listing-form.html`):** Verified student fills in title, category, condition, campus pickup location, max borrow days, optional Facebook profile link, optional Damage/Liability switch + Peso amount/terms, and selects an image file.
2. **Client Validation (`js/items.js`):** Validates Facebook URL hostname (`facebook.com` / `fb.com`) and Peso liability amount before packing fields and file into a `FormData` instance.
3. **Server Multipart Parsing (`POST /api/items`):** Multer buffers the image in memory (`<= 5 MB`, MIME `image/jpeg`, `image/png`, or `image/webp`).
4. **Storage & DB Write:** `uploadItemImage()` uploads the buffer to `item-images/<userId>/<timestamp>_<rand>.<ext>` in Supabase Storage, retrieves its public CDN URL, and inserts the normalized record into `public.items` with `status: 'available'`.

### Flow C: Peer-to-Peer Borrowing Lifecycle & State Machine

Every borrow request moves through a strict state machine coordinated between the **Borrower** (`item.html`, `my-borrows.html`) and the **Item Owner** (`my-listings.html`, `return.html`):

```mermaid
stateDiagram-v2
    [*] --> pending : Borrower submits request (POST /api/requests)

    pending --> cancelled : Borrower cancels (POST /cancel)
    pending --> rejected : Owner declines with reason (POST /reject)
    pending --> rejected : Competing request approved (approve_request RPC)
    pending --> approved : Owner approves (POST /approve -> approve_request RPC)

    approved --> borrowing : Owner confirms campus handover (POST /pickup)<br/>[Item status -> borrowed]

    borrowing --> return_submitted : Borrower initiates return (POST /return)
    borrowing --> returned : Owner confirms direct return (POST /confirm-return)<br/>[Item status -> available]

    return_submitted --> returned : Owner inspects & confirms (POST /confirm-return)<br/>[Item status -> available]

    cancelled --> [*]
    rejected --> [*]
    returned --> [*]
```

### Flow D: Personal & Community Analytics Pipeline

When a student opens [`dashboard.html`](../dashboard.html), two parallel requests fire via `Promise.allSettled`:
1. **`GET /api/analytics/me` (Authenticated):** Runs 5 indexed `COUNT` / `SELECT` queries on `items` and `borrow_requests` scoped to `req.user.id` → populates the 4 stat cards (*Active Listings*, *Currently Borrowing*, *Pending Requests*, *Completed Returns*), the 20-row *My Borrowing History* table, and the 10-event *Recent Activity* feed.
2. **`GET /api/analytics/community` (Campus-Wide):** Tallies all catalog items by `category` and all borrow requests by `borrower.college` (`CICS`, `COE`, `CET`, `CAFAD`) → [`js/analytics.js`](../js/analytics.js) renders the **Top Items by Category** doughnut chart and **Borrowing Activity by College** bar chart with Chart.js.

---

## 10. Security Controls, Patterns & Resilience Idioms

| Concern | How lendNborrow Solves It |
| :--- | :--- |
| **Credential & Key Isolation** | `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` live exclusively in `server/.env`. RLS is enabled with zero public policies so anon keys cannot read tables directly. |
| **Session Theft (XSS / Token Leakage)** | Access tokens are stored in `HttpOnly`, `SameSite=Lax` cookies (`secure: true` in production) rather than `localStorage`, making them inaccessible to client-side scripts. |
| **DOM XSS Prevention** | Production frontend modules (`js/items.js`, `js/layout.js`, `js/analytics.js`, page scripts) build UI nodes with `document.createElement` and `.textContent` instead of `innerHTML`. |
| **Malicious Link Injection (`javascript:`)** | `facebook_url` is parsed with the WHATWG `URL` constructor on both client and server, enforcing `http:`/`https:` protocols, `facebook.com`/`fb.com` hostnames, non-empty profile paths, and a Postgres regex `CHECK` constraint. |
| **Identity Immutability** | `PATCH /api/auth/profile` ignores changes to `full_name` and `student_number` once they are populated, preventing verified students from impersonating another SR-Code mid-semester. |
| **Race Conditions on Approval** | `approve_request` uses `SELECT ... FOR UPDATE` inside a PL/pgSQL transaction so two simultaneous approvals cannot double-book the same item. |
| **Schema & RPC Graceful Fallback** | If a deployment environment has not yet executed `002_functions.sql`, `003_add_item_liability.sql`, or `004_add_item_facebook_url.sql`, `items.js` and `requests.js` detect missing-column/missing-RPC errors and fall back to safe sequential queries or actionable migration hints rather than throwing opaque `500` errors. |
