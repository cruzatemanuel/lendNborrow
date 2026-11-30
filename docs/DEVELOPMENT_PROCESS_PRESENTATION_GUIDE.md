# Presentation Guide: Development Process (`lendNborrow`)

> **Course:** IT 314 — Web Systems and Technologies (Business Analytics Track)  
> **Assigned Section:** *Development Process – Explain how your group designed and developed the website using HTML, CSS, JavaScript, and other tools.*  
> **Project:** **lendNborrow** — Peer-to-Peer Campus Item Lending & Borrowing Platform for BatStateU Alangilan (`@g.batstate-u.edu.ph`)

---

## 1. Your Goal in This Section

When explaining the **Development Process**, the panel wants to see that your group didn't just assemble pages randomly—you followed a structured engineering workflow from **UI/UX prototyping** to **front-end engineering**, **back-end API design**, **database/analytics integration**, **testing**, and **cloud deployment**.

### Key Takeaways to Highlight (30-Second Summary)
1. **Prototype-First Design:** Started with wireframes, user flows (`docs/flows.md`), and a visual reference prototype (`docs/Guided_Website/`) using BatStateU's collegiate Maroon & Gold identity before writing production code.
2. **Zero-Framework, Standards-Based Frontend:** Built with semantic **HTML5**, a custom **CSS3 Design Token** system, and modular **Vanilla JavaScript (ES Modules)**—no heavy frontend frameworks or build bundlers required.
3. **Secure 3-Tier Architecture:** The browser never talks directly to the database or holds API keys. Every action goes through a **Node.js + Express** REST API (`server/src/app.js`) using `HttpOnly` session cookies to **Supabase** (PostgreSQL, Auth, and Storage).
4. **Business Analytics Integration:** Used **Chart.js** paired with live `/api/analytics` aggregation endpoints to turn campus lending transactions into actionable personal and college-level visual insights.
5. **Team Workflow, QA & Deployment:** Developed incrementally across structured phases using **Git/GitHub** feature branches, verified via an automated end-to-end **API smoke test** (`server/scripts/smoke-test.js`), and deployed live on **Render**.

---

## 2. Suggested Slide Breakdown & Ready-to-Read Speaker Script

If your part is **2 to 4 minutes**, split your explanation across **3 clean slides**:

### Slide 1: Design Approach & Incremental Workflow
**What to put on the slide:**
- **7-Phase Iterative Workflow:** UI Spec & Flows → Express & DB Setup → GSuite Auth → Item Catalog → Borrow/Return Lifecycle → BA Analytics Dashboard → QA & Render Deployment
- **Design System:** BatStateU Collegiate Maroon (`#8B1E24`) & Warm Gold (`#B47814`) palette
- **Reference-to-Production Rule:** Used an interactive UI prototype (`Guided_Website`) strictly for visual layout, then engineered a real 3-tier production stack from scratch

**What to say (Speaker Script):**
> *"For our development process, our group followed a structured, seven-phase workflow—moving from scope and user-flow specification all the way to automated testing and cloud deployment. During the design phase, we mapped out the complete peer-to-peer lending lifecycle and created a visual prototype anchored on BatStateU's Maroon and Gold collegiate identity. Rather than relying on temporary browser storage, we used that prototype strictly as a visual blueprint and engineered a secure, three-tier full-stack web application."*

---

### Slide 2: Core Web Technologies (HTML5, CSS3, Vanilla JS)
**What to put on the slide:**
- **HTML5 (Multi-Page Architecture):** 14 semantic pages (`index`, `browse`, `item`, `listing-form`, `dashboard`, etc.) with responsive viewports, accessible modals, and lazy-loaded media
- **CSS3 (Token-Driven UI):** `:root` custom properties in `css/theme.css` + responsive Grid/Flexbox layouts, persistent sidebar/mobile drawer, and 60fps 3D interactive cards in `css/styles.css`
- **JavaScript (ES Modules):** Domain-separated modules (`api.js`, `auth.js`, `items.js`, `requests.js`, `analytics.js`, `layout.js`) with strict XSS protection (`textContent` over `innerHTML`)

**What to say (Speaker Script):**
> *"On the frontend, we deliberately chose standard HTML5, CSS3, and Vanilla JavaScript ES Modules with zero build step. For HTML, we structured 14 dedicated semantic pages covering onboarding, catalog browsing, handover tracking, and analytics. For CSS, we separated our visual design tokens into `theme.css` using CSS variables—defining typography like Coolvetica and DM Sans alongside status colors—while `styles.css` handles responsive CSS Grid layouts, a mobile slide-out drawer, and GPU-accelerated hover interactions that respect reduced-motion accessibility settings. For JavaScript, we used native ES Modules so our frontend mirrors our backend domains. Every network call flows through a single centralized wrapper, `api.js`, and all user-generated content is rendered with `document.createElement` and `textContent` to prevent Cross-Site Scripting (XSS)."*

---

### Slide 3: Backend, Database, Analytics & Dev Tools
**What to put on the slide:**
- **Node.js + Express (`server/`):** Serves static pages & `/api/*` REST routes; enforces `@g.batstate-u.edu.ph` domain rules; handles image uploads with `Multer` and `HttpOnly` cookies
- **Supabase (Postgres, Auth, Storage):** Relational tables with Row-Level Security (RLS), `item-images` cloud bucket, and atomic PL/pgSQL functions (`approve_request`, `confirm_return`)
- **Chart.js (Business Analytics):** Live doughnut & bar visualizations for *Top Items by Category* and *Borrowing Activity by College*
- **Git, Smoke Testing & Render:** Feature-branch PR workflow on GitHub, automated `smoke-test.js` verification, and live hosting on Render

**What to say (Speaker Script):**
> *"To power the platform and align with our Business Analytics track, we paired our frontend with modern backend and cloud tools. A single Node.js and Express server serves our frontend pages and exposes protected REST endpoints, keeping all Supabase secret keys strictly on the server behind HttpOnly session cookies. For data persistence, we used Supabase PostgreSQL, Auth, and Storage—automating institutional `@g.batstate-u.edu.ph` email verification and writing PostgreSQL stored functions so approving one borrow request automatically declines competing requests in a single atomic transaction. On the Student Dashboard, we integrated Chart.js to visualize real-time borrowing demand by category and across BatStateU colleges. Finally, our team collaborated through Git and GitHub pull requests, validated the API lifecycle with a custom Node smoke-test script, and deployed the live system on Render."*

---

## 3. Deep-Dive Technical Reference (How Everything Works Under the Hood)

Use this section to master the exact files and architecture in case your instructor or panel asks detailed technical questions.

### System Architecture & Request Flow

```mermaid
flowchart LR
    subgraph Browser["Browser Client (HTML + CSS + ES Modules)"]
        Pages["14 Semantic HTML Pages\n(browse, dashboard, item...)"]
        Layout["js/layout.js\n(Sidebar, Modals, Toasts)"]
        Services["Domain JS Modules\n(auth, items, requests, analytics)"]
        ApiClient["js/api.js\n(Central fetch + Cookie Credentials)"]
        Charts["Chart.js CDN\n(BA Visualizations)"]
    end

    subgraph Server["Backend (Node.js + Express)"]
        App["server/src/app.js\n(Static Server + REST Router)"]
        AuthMW["middleware/auth.js\n(HttpOnly Cookie + Verified Guard)"]
        Routes["routes/*.js\n(auth, items, requests, analytics)"]
    end

    subgraph Cloud["Supabase Cloud Services"]
        SBAuth["Supabase Auth\n(@g.batstate-u.edu.ph)"]
        SBDB["PostgreSQL + RLS\n+ PL/pgSQL Functions"]
        SBStore["Supabase Storage\n(item-images bucket)"]
    end

    Pages --> Layout
    Pages --> Services
    Services --> Charts
    Services --> ApiClient
    ApiClient <-->|"JSON / FormData\n(/api/*)"| App
    App --> AuthMW --> Routes
    Routes <--> SBAuth
    Routes <--> SBDB
    Routes <--> SBStore
```

---

### A. How We Used HTML5
Instead of a complex Single-Page Application (SPA) bundler, we built a **Multi-Page Application (MPA)** with **14 purpose-built HTML documents** at the project root:
- **Public & Onboarding:** `index.html` (landing page + live catalog preview), `signup.html`, `check-email.html`, `signin.html`, `auth-callback.html`, `404.html`
- **Core Marketplace:** `browse.html` (search & multi-filter catalog), `item.html` (item detail & borrow request modal), `listing-form.html` (create/edit item with optional Damage & Liability compensation)
- **Lending Lifecycle & Analytics:** `my-listings.html` (owner approvals & pickup handover), `my-borrows.html` (borrower tracking & return submission), `return.html` (owner return confirmation), `dashboard.html` (personal KPIs + campus charts), `profile.html`

**Key HTML Engineering Practices:**
- **Semantic Structure & Accessibility:** Uses `<header>`, `<main>`, `<nav>`, ARIA attributes (`aria-hidden`, accessible modal dialogs), and proper `<label>` bindings on forms.
- **Performance Optimization:** Preconnects to Google Fonts (`DM Sans` and `IBM Plex Mono`), uses crisp scalable vector icons (`assets/logo.svg` and inline SVGs), and sets `loading="lazy"` on item photos.

---

### B. How We Used CSS3
Our styling is split cleanly into two stylesheets with **no external CSS framework** (no Bootstrap or Tailwind bloat):

1. **`css/theme.css` (Design Tokens Layer):**
   - Declares CSS Custom Properties (`:root` variables) so colors, spacing, shadows, radii, and fonts stay consistent across all 14 pages.
   - Loads custom display typography (`@font-face` for **Coolvetica**) paired with **DM Sans** for UI legibility and **IBM Plex Mono** for student numbers, dates, and peso amounts.
   - Defines semantic tokens: BatStateU Maroon (`--maroon: #8B1E24`), Collegiate Amber (`--gold: #B47814`), status badges (`--green`, `--red`, `--blue`), and deep warm charcoal (`--sidebar-bg: #161513`) for navigation chrome.
2. **`css/styles.css` (Layout, Components & Responsive Polish):**
   - Uses **CSS Grid** (`.stat-panel-grid`, catalog item grids) and **Flexbox** for fluid desktop-to-mobile responsiveness.
   - Implements a **persistent left-hand sidebar** (`248px` wide on desktop) that automatically transforms into an **off-canvas slide-out mobile drawer** on smaller viewports.
   - Features interactive **3D card tilt and radial cursor-tracking spotlight glows** (`--mouse-x`, `--mouse-y`, `--rotate-x`, `--rotate-y`) on dashboard and listing cards, while respecting `@media (prefers-reduced-motion: reduce)` and touch screens (`pointer: coarse`).

---

### C. How We Used JavaScript (Vanilla ES Modules)
Every frontend script uses native browser ES Modules (`<script type="module">`), organized by domain inside `js/`:

| File | Responsibility in the Frontend |
| :--- | :--- |
| `js/config.js` | Exports `API_BASE = '/api'`—contains **zero secrets or API keys**. |
| `js/api.js` | **Sole module that calls `fetch()`**. Automatically serializes JSON vs. `FormData` (for image uploads), attaches `credentials: 'same-origin'` for session cookies, parses errors, and redirects expired (`401`) sessions cleanly to `signin.html`. |
| `js/layout.js` | Dynamically injects the shared header, persistent sidebar, and mobile drawer across pages so navigation is maintained in one place. Provides toast notifications, confirmation modals, and `requestAnimationFrame` + `MutationObserver` bindings for interactive card glow/tilt. |
| `js/auth.js` | Handles registration, login, logout, Google OAuth session exchange, profile updates, and in-memory user caching (`getMe()`). |
| `js/items.js` | Manages catalog queries (`URLSearchParams`), listing CRUD, Philippine Peso (`₱`) liability formatting, and **XSS-safe DOM card creation** (`createItemCardElement` strictly uses `document.createElement` and `textContent`, never `innerHTML`). |
| `js/requests.js` | Drives borrow request creation, approval, rejection, cancellation, pickup handover, and return confirmation transitions. |
| `js/analytics.js` | Fetches `/api/analytics/me` and `/api/analytics/community`, populates the 4 KPI stat cards, renders the chronological activity feed, and initializes **Chart.js** visualizations with graceful empty states. |

---

### D. Other Tools & Technologies Used

1. **Node.js & Express (`server/src/app.js`):**
   - Single unified backend serving both static frontend assets and `/api/*` REST routes (`/api/health`, `/api/auth`, `/api/items`, `/api/requests`, `/api/analytics`).
   - Uses **`cookie-parser`** for signed `HttpOnly` cookies, **`dotenv`** (`server/src/config/env.js`) for environment validation, and **`multer`** (in-memory buffer middleware) to validate and upload item photos up to Supabase Storage.
   - Custom auth middleware (`server/src/middleware/auth.js`) enforces both valid sessions (`requireAuth`) and verified BatStateU student status (`requireActiveVerifiedStudent`) before any listing or borrow mutation runs.

2. **Supabase (PostgreSQL, Auth & Storage):**
   - **Supabase Auth:** Automates institutional verification by restricting sign-ups strictly to `@g.batstate-u.edu.ph` emails and requiring inbox confirmation—eliminating manual admin approval queues.
   - **PostgreSQL + Migrations (`supabase/migrations/`):**
     - `001_initial_schema.sql`: Defines `profiles`, `items`, and `borrow_requests` tables with foreign keys, check constraints, indexes, and Row Level Security (RLS).
     - `002_functions.sql`: Implements `SECURITY DEFINER` PL/pgSQL functions (`approve_request` and `confirm_return`). When an owner approves one student's request, PostgreSQL atomically marks competing pending requests for that same item as `rejected`—preventing double-booking race conditions!
     - `003_add_item_liability.sql`: Adds optional damage & liability compensation columns (`has_liability`, `liability_amount`, `liability_terms`) to `items`.
   - **Supabase Storage:** Stores uploaded item photos inside the public-read `item-images` bucket, provisioned reproducibly via `server/scripts/configure-bucket.js`.

3. **Chart.js (via CDN):**
   - Directly supports the **Business Analytics (BA)** academic track on `dashboard.html`.
   - Renders two live community charts aligned with our brand color ramp:
     1. **Top Items by Category** (Doughnut Chart) — reveals which academic tool categories (e.g., *Electronics & Gadgets*, *Lab Equipment*, *Drafting Tools*, *Books*) have the highest supply/demand.
     2. **Borrowing Activity by College** (Bar Chart) — tracks peer lending engagement across BatStateU colleges (CICS, CEAFA, CIT, CABEIHM, CAS).

4. **Development, Testing & Deployment Tools:**
   - **Git & GitHub:** Used feature branches (e.g., `Side-Navigation`, `Damage-&-Liab`, `dashboard-changes`), pull requests, and `.gitignore` + `.env.example` rules so credentials were never exposed in source control.
   - **Automated API Smoke Testing (`server/scripts/smoke-test.js`):** Executed via `npm --prefix server run smoke` to automatically test server health, non-BatStateU email rejection, catalog pagination, analytics payload structure, and full two-user borrow-to-return lifecycle steps.
   - **Render Cloud Hosting:** Deployed as a live production web service at `https://lendnborrow.onrender.com/`.

---

## 4. Phased Development Timeline (How the Group Built It Step-by-Step)

If asked *"How did your group divide or sequence the work?"*, walk through these **7 milestones** (from `CONTEXT.md`):

1. **Phase 0.5 — Scope & UI Specification:** Froze the sitemap, borrowing state machine (`pending → approved → borrowing → return_submitted → returned`), database schema, and Maroon/Gold UI design tokens from our prototype reference.
2. **Phase 1 — Express API & Database Setup:** Initialized the Node/Express server, Supabase PostgreSQL tables, RLS policies, Storage bucket script, and `/api/health` endpoint.
3. **Phase 2 — Institutional Authentication:** Built `@g.batstate-u.edu.ph` domain enforcement, email confirmation flow, `HttpOnly` cookie sessions, and locked student profile identity fields (Name & SR-Code).
4. **Phase 3 — Item Catalog & Listings:** Implemented multipart image uploads (`Multer` → Supabase Storage), debounced keyword search, category/college filters, and optional Damage & Liability disclosures.
5. **Phase 4 — Borrowing & Return Lifecycle:** Wired peer requests, atomic SQL mutual-exclusion approvals, physical campus pickup confirmation, borrower return submission, and owner condition verification.
6. **Phase 5 — Business Analytics Dashboard:** Built personal KPI stat cards, the real-time activity timeline, and the two live Chart.js campus analytics charts.
7. **Phase 6 & 7 — UI Polish, QA & Cloud Deployment:** Added persistent sidebar/mobile drawer navigation, interactive card spotlight effects, automated API smoke tests, demo-data cleanup scripts (`cleanup_demo_data.sql`), and production deployment on Render.

---

## 5. Anticipated Panel Q&A Cheat Sheet

**Q1: Why did your group use plain HTML, CSS, and Vanilla JavaScript instead of React, Vue, or Tailwind?**
> **Answer:** *"We wanted direct mastery over core web standards, fast page loads, and zero build-step complexity. By using CSS Custom Properties (`theme.css`) for design tokens and native ES Modules (`js/*.js`) with a shared layout injector (`layout.js`), we achieved component-like modularity and clean separation of concerns without shipping heavy framework bundles to students on mobile campus networks."*

**Q2: How did you keep the website secure if the frontend is written in Vanilla JavaScript?**
> **Answer:** *"Three ways: First, the browser never communicates directly with Supabase and holds zero API keys—every request goes through our Express `/api` backend. Second, session tokens are stored in `HttpOnly` cookies rather than `localStorage`, protecting sessions from script theft, and we render all dynamic text with `textContent` instead of `innerHTML` to block XSS. Third, every protected route re-verifies student status and item ownership on the server."*

**Q3: How did you prevent two students from borrowing the exact same item at the same time?**
> **Answer:** *"Instead of handling approvals with multiple separate client calls, we wrote a PostgreSQL `SECURITY DEFINER` function (`approve_request` in `002_functions.sql`). Inside a single atomic database transaction, it verifies the item is still `available`, approves the chosen request, and automatically rejects all other competing pending requests for that item."*

**Q4: How does your development process align with the Business Analytics (BA) track?**
> **Answer:** *"From the database schema up to the UI, we structured `items`, `profiles` (including `college`), and `borrow_requests` timestamps so our `/api/analytics/me` and `/api/analytics/community` endpoints can aggregate lending KPIs in real time. Using Chart.js on `dashboard.html`, students and campus stakeholders can immediately see resource utilization by item category and borrowing activity across BatStateU colleges."*

**Q5: How did your team test the system before deploying to Render?**
> **Answer:** *"Alongside manual cross-device testing for desktop and mobile drawers, we wrote an automated verification script (`server/scripts/smoke-test.js`). Running `npm --prefix server run smoke` automatically checks database connectivity, verifies that non-BatStateU emails like `@gmail.com` are rejected with HTTP 400, validates catalog and analytics JSON schemas, and simulates a complete owner-and-borrower lending cycle."*
