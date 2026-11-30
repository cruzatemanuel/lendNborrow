# Speaker Script: Development Process (`lendNborrow`)

> **Speaker Role:** Development Process (Design, HTML, CSS, JavaScript, Backend, Analytics & Tools)  
> **Includes:**  
> 1. **Standard Version (~2.5 – 3 minutes)** — Detailed, natural flow for a full presentation  
> 2. **Short Version (~1 – 1.5 minutes)** — Fast, punchy version if your group is tight on a 10-minute timer

---

## Option 1: Standard Presentation Script (~2.5 – 3 Minutes)

### Part 1: Intro & Design Process (~35 seconds)
*[Cue: Transition from previous teammate / Show Development Process Overview Slide]*

"Thank you, **[Previous Speaker's Name]**. Now, I’ll walk you through our **Development Process**—how our group designed, built, tested, and deployed **lendNborrow** from scratch.

Before writing our production code, we started with **UI and workflow planning**. We mapped out the complete peer-to-peer lending lifecycle—from item listing and request approval to physical campus handover and return confirmation—and built a visual prototype anchored on BatStateU’s **Maroon and Gold** collegiate identity. Once our user flows and wireframes were finalized, we moved into full-stack development using a clean, **three-tier architecture**."

---

### Part 2: Frontend — HTML, CSS, and Vanilla JavaScript (~65 seconds)
*[Cue: Advance to Frontend Stack Slide — HTML5, CSS3, Vanilla JS]*

"For the frontend, we deliberately chose **core web standards—plain HTML5, CSS3, and Vanilla JavaScript ES Modules**—without relying on heavy frameworks or build bundlers. This gave us fast page loads on campus mobile networks and full control over our code.

- **First, with HTML5:** We structured **14 semantic pages** covering student onboarding, catalog browsing, borrow tracking, and our analytics dashboard. We focused on usability and performance by adding accessible modal structures, crisp SVG icons, and lazy-loaded item photos.
- **Second, with CSS3:** Instead of using external UI libraries like Bootstrap, we built our own **Design Token system** inside `theme.css` using CSS custom properties for typography, spacing, and status colors. Then in `styles.css`, we used **CSS Grid and Flexbox** to make every screen responsive—featuring a persistent desktop sidebar that converts into a slide-out mobile drawer on phones, plus smooth interactive card spotlights that automatically respect reduced-motion accessibility settings.
- **Third, with JavaScript:** We organized our scripts using native **ES Modules**. A shared `layout.js` module injects our navigation and toast notifications across pages, while a single centralized `api.js` client handles all server requests and session redirects. Most importantly for security, we render all user-generated text using `document.createElement` and `textContent` rather than `innerHTML` to prevent Cross-Site Scripting (XSS)."

---

### Part 3: Backend, Database, Analytics & Other Tools (~65 seconds)
*[Cue: Advance to Backend, Supabase, Chart.js & Tooling Slide]*

"To power the system securely and align with our **Business Analytics** track, we integrated modern backend, database, and collaboration tools:

- **Node.js and Express:** Our browser never talks directly to the database and holds zero secret keys. Instead, one unified Express server serves our static pages and exposes protected `/api` REST endpoints. We used **HttpOnly cookies** for secure sessions and **Multer** to process item photo uploads.
- **Supabase (PostgreSQL, Auth, and Storage):** We used Supabase Auth to enforce strict **`@g.batstate-u.edu.ph`** GSuite verification automatically—so no manual admin approval queue is needed. In PostgreSQL, we enabled Row-Level Security and wrote **atomic SQL functions** so that when an owner approves one borrow request, any competing pending requests for that same item are automatically declined—preventing double-booking.
- **Chart.js for Business Analytics:** On the Student Dashboard, we connected live aggregation endpoints to **Chart.js** to visualize **Top Items by Category** and **Borrowing Activity by College**, turning everyday transactions into real campus resource insights.
- **Git, Automated Testing, and Render:** Finally, our group collaborated through **Git and GitHub** feature branches and pull requests. Before going live, we built an automated **API smoke-test script** in Node.js to verify domain restrictions, analytics schemas, and the full borrow-to-return workflow, and deployed our live production app on **Render**.

That covers how we designed and engineered **lendNborrow**. I’ll now pass the floor to **[Next Speaker's Name]** for **[Next Section, e.g., the Live Demo]**."

---

## Option 2: Short / Time-Saver Script (~75 Seconds)
*Use this version if your group needs to save time for the live demo!*

"Thank you, **[Previous Speaker's Name]**. Let me walk you through how our group designed and developed **lendNborrow**.

We began by mapping out the student lending flow and establishing a responsive **BatStateU Maroon and Gold** design system before building a secure three-tier web application.

On the **frontend**, we built **14 semantic HTML5 pages** styled with a custom **CSS3 variable token system**, responsive CSS Grid layouts, and a mobile drawer—without any bulky CSS frameworks. For interactivity, we used modular **Vanilla JavaScript ES Modules**, routing all network calls through a single `api.js` client and using `textContent` to prevent XSS attacks.

On the **backend**, a **Node.js and Express** server handles all `/api` routes, image uploads via **Multer**, and `HttpOnly` cookie sessions—keeping all credentials strictly server-side. For our database and cloud storage, we used **Supabase**, enforcing **`@g.batstate-u.edu.ph`** GSuite verification and using atomic **PostgreSQL functions** so items can never be double-booked.

To support our **Business Analytics** track, we integrated **Chart.js** on the dashboard to visualize live borrowing demand by category and across BatStateU colleges. Finally, we collaborated via **Git and GitHub** pull requests, verified the system with an automated Node **smoke-test script**, and deployed the live platform on **Render**.

I’ll now turn it over to **[Next Speaker's Name]**."

---

## Quick Delivery Tips
- **Slow down on the tech names:** Pause briefly after saying **HTML5**, **CSS3**, **Vanilla JavaScript**, **Node/Express**, **Supabase**, and **Chart.js** so the panel can check each item off their rubric.
- **Emphasize two "wow" engineering points:**
  1. *"The browser holds zero API keys—everything goes through Express with HttpOnly cookies."*
  2. *"Atomic PostgreSQL functions prevent double-booking when an item is approved."*
