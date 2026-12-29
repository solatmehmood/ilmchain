# Ilmchain Bible (`ILMCHAIN_BIBLE.md`)

> Where this file differs, `CLAUDE.md` wins: no subscription plans or size limits, grace or read-only mode (rules 15, 16); no forced password change; no SMS; one Export button, CSV only; school/person columns left-aligned (rule 6).

> **Canonical Product, Architecture, Security & UI Specification**  
> **Brand & Domain:** Ilmchain (`ilmchain.com`) — Multi-year, multi-session school management SaaS platform supporting ongoing academic sessions (defaulting to `2026–27` for initial setup/demo data, with support for switching or adding future sessions).

---

## 1. Tech Stack & Hosting

- **Frontend:** Next.js (App Router, React, TypeScript) + Tailwind CSS
- **Database & Auth:** PostgreSQL on Supabase with strict **Row-Level Security (RLS)**
- **Hosting:** Vercel or Cloudflare Pages (starting on free/low-cost tiers and scaling smoothly as schools join)

---

## 2. Routing & Branded Logins

1. **Platform Owner (Super Admin) Route:**
   - `ilmchain.com/login` → Super Admin login → routes directly to the **Super Admin Overview Dashboard** (total registered schools, income/revenue, overdue accounts, billing states, and feature `ON/OFF` toggles).
2. **Branded School & Campus Routes:**
   - `ilmchain.com/[schoolSlug]/login` (Single-Campus School)
   - `ilmchain.com/[schoolSlug]/[campusSlug]/login` (Multi-Campus School Group, e.g., `ilmchain.com/beacons/campus-1`, `campus-2`, `campus-3`)
   - **Branded Login Requirements:** Matches `reference/ilmchain-claude-mockup.html`'s restrained SaaS craftsmanship; keeps the Ilmchain backdrop, displays the school's logo (or crest fallback), school name, and active session (`2026–27`), and applies the school's chosen accent color (set inside the Principal portal after login) strictly to the login card header and `Sign In` button. **No campus dropdown or theme picker appears on the login page** — every user's email is strictly unique (duplicate emails blocked on registration) and automatically routes them to their registered campus and role dashboard.
3. **Self-Service Profile & Post-Logout Routing (All Roles):**
   - Every role (`Super Admin`, `Executive Principal`, `School Admin`, `Accountant`, `Teacher`, `Parent / Student`) has access to a **My Profile** panel to update personal fields (full name, phone/contact, avatar/photo) while strictly keeping `role`, `school_id`, and `campus_id` read-only and immutable.
   - Every user's **Profile** panel contains a clear **Logout** button that clears the session and routes cleanly back to `ilmchain.com/login` (`Super Admin`) or `ilmchain.com/[schoolSlug]/login` / `ilmchain.com/[schoolSlug]/[campusSlug]/login` (school/campus users).

---

## 3. Multi-Campus & Strict Data Isolation

- Supports both **single-campus schools** and **multi-campus school groups** (`Campus 1`, `Campus 2`, `Campus 3`, etc.).
- **Mandatory Tenant & Campus Validation:** Every record must validate `school_id` and `campus_id` on **create, read, update, and delete**.
- **Zero Cross-Campus Leakage:** Actions inside `Campus 1` must **never** read, overwrite, update, or delete data in `Campus 2` or `Campus 3`.
- **Defense-in-Depth:** Enforce server-side role/permission checks, billing-state guards (`Active`, `Grace Period`, `Read-Only Lockout`), `ON/OFF` feature toggles, and PostgreSQL Row-Level Security (RLS).

---

## 4. Roles & Responsibilities

1. **Super Admin (Platform Owner)**
   - Registers single-campus and multi-campus schools.
   - Assigns `[schoolSlug]` and `[campusSlug]`.
   - Sets billing state (`Active`, `Grace Period`, `Read-Only Lockout`).
   - Toggles platform features `ON/OFF` per school/campus.
   - Monitors platform overview metrics (registered schools, revenue/income, overdue accounts).
2. **Executive Principal**
   - Top leadership role for a single school or multi-campus group.
   - Monitors campus progress, staff overview, students, fees, and expenses without routine voucher or data-entry tasks.
3. **School Admin**
   - Operates under the Executive Principal.
   - Manages students (including sibling links), classes/sections, staff, school/campus profile & logo, and background color selection.
4. **Accountant**
   - Manages fee vouchers, balances, defaulters, `OpEx` vs. `CapEx` expenses, and parent fee SMS notifications (voucher created, due/defaulter reminder, payment received).
5. **Teacher**
   - Manages assigned classes/subjects, attendance (including Zoom/Google Meet auto-attendance), daily diaries/notices, and test schedules/reports.
6. **Parent / Student**
   - Views linked student/sibling records, fee status/vouchers, attendance, daily diary, test reports, PTMs, and submits complaints/feedback.

---

## 5. Billing States & Feature Toggles

- **Billing States:**
  - `15-Day Free Trial` (`Trial`): Optional initial billing state on school registration. Full access for 15 days; on expiry without purchasing a paid plan, all signed-in users are **automatically logged out**, the application is **inaccessible**, and **login is blocked** until a paid plan is purchased.
  - `Active`: Full read/write access across all enabled modules (monthly anniversary billing starts on the exact first payment date).
  - `Grace Period`: Full access with a persistent, non-blocking amber warning banner reminding leadership/admin of upcoming renewal.
  - `Read-Only Lockout` / Post-Grace Lockout: Configurable per platform rules between **Blur Mode Lockout** (application rendered in blur mode behind a lockout notice blocking all actions until payment is restored) or **Force Sign-Out & Block Sign-In** (immediately signs out already-signed-in users and blocks new sign-ins until paid). All create, update, delete, and SMS/export mutation actions remain strictly blocked server-side.
- **School Onboarding Credentials & Per-School Enabled Roles:** Whenever Super Admin registers or edits a school, Super Admin selects which roles are enabled for that school (**Required:** `School Admin`, `Teacher`; **Optional ON/OFF:** `Executive Principal`, `Accountant`, `Parent / Student`). If `Accountant` is toggled `OFF` for a school, Class Fee Setup & fee controls automatically unlock inside the `School Admin` panel; if `Accountant` is `ON`, Accountant owns fee structures & challans while School Admin sees fees read-only. Login credentials (branded portal URL `ilmchain.com/[slug]/login`, admin email, and temporary password) are automatically emailed to the entered principal email address.
- **Feature Toggles (`ON/OFF`):**
  - Super Admin can toggle modules `ON/OFF` (e.g., Fee Vouchers & SMS, Online Auto-Attendance, Daily Diary, Test Reports, PTM & Complaints). Disabled modules are hidden or clearly marked unavailable and blocked server-side.

---

## 6. UI & Demo Standards

- **Aesthetic:** Clean, restrained, senior SaaS UI — no generic AI gradients, neon clutter, or visual gimmicks.
- **Motion:** Subtle `150ms–200ms` transitions.
- **Typography:** Word-by-word capitalized headings; tabular numerals (`tabular-nums`) for financial and academic metrics.
- **Background-Only Color Customization:** 3–4 preset background color options + custom background color picker affecting **background surfaces only**. Font style and font color remain strictly standardized and high-contrast.
- **Guidance:** Role-specific "How To Use" walkthrough video tabs — Super Admin adds/manages videos per role (`Executive Principal`, `School Admin`, `Accountant`, `Teacher`, `Parent / Student`), and each role automatically sees only the videos published for its own panel.
- **Demo Data Cap:** Strict **3–5 sample records** per module for clarity and fast scanning.

---

## 7. Registered Project Skills & Locked Modules
- **Locked Modules:**
  - `Super Admin` (Login + Overview, Revenue & Growth, Schools & Billing, Plans & Pricing, Feature Toggles, Billing & Lockout Rules, Deleted Schools, How to Use, Account Settings, Billing Bell) — **🔒 LOCKED** (`design-preview/super-admin-locked.html`). Do not alter without explicit user approval.
  - `Branded School Login & Executive Principal` (Branded Login + Executive Overview, 3-Level Campus Selector, Staff Directory, Fees & Expenses, Attendance & Issues with Issue Details Drawer, Announcements, How to Use, Account Settings with School Logo & Accent Color) — **🔒 LOCKED** (`design-preview/executive-principal-locked.html`). Do not alter without explicit user approval.
  - `School Admin` (All 12 Surfaces: Overview & Session, School Setup with self-role/last-admin lock & Accountant-fallback Monthly Fee Setup, Students & Admissions, Sibling Links, View-Only Online Classes & History, Master Test Schedule, Test Reports, PTMs, Operational Reports, Expenses & Assets, Minimalist Complaints & Feedback + Issue Details Drawer, How to Use, Global Center-Aligned Tables & Modals/Drawers) — **🔒 LOCKED** (`design-preview/school-admin-locked.html`). Do not alter without explicit user approval.
  - `Accountant` (All 6 Surfaces: Overview, 2-Level Scalable Class Fees Drill-Down, 2-Tab Fees & Challans, Collections & Receipts, Defaulters List, How to Use, Any-Month Pickers, CSV & PDF Exports, Live Responsiveness Verified) — **🔒 LOCKED** (`design-preview/accountant-locked.html`). Do not alter without explicit user approval.
  - `Teacher` (All 9 Surfaces + 5 Drawers: Overview with Class/Subject Filter & Clickable Cards, Daily Attendance with Progress Bar, Minimalist Daily Diary & Notices, Online Classes, Test Schedule, Exam Marks with CSV/PDF Export, Minimalist Feedback to School, Minimalist 5-Column Parent Meetings, How to Use, Live 3-Viewport Responsiveness Verified) — **🔒 LOCKED** (`design-preview/teacher-locked.html`). Do not alter without explicit user approval.
  - `Parent / Student` (All 9 Surfaces + Drawers/Modals: Non-Technical Ultra-Minimalist My Children, 2-Tab Fees & Receipts, Daily Diary & Notices, Online Classes, 2-Tab Tests & Results, Report Card, Complaints & Feedback, Parent Meetings, How to Use, Clickable KPIs & Rows, Live 3-Viewport Responsiveness Verified) — **🔒 LOCKED** (`design-preview/parent-locked.html`). Do not alter without explicit user approval.
- **Registered Project Skills:**
- `skills/ui-design-standards.md` — Locked visual reference (`reference/ilmchain-claude-mockup.html`), typography, background-only theming, branded login, and Profile/Logout standards.
- `skills/domain-workflows.md` — Role navigation, routes/slugs, workflows, and campus/billing/feature guards.
- `skills/qa-and-regression.md` — Mandatory test scenarios, module QA matrices, and `BUG-xxx` regression lock rules.
- `skills/qa-module.md` — Reusable module-by-module QA audit skill (asks which module first → zero-omission UI & micro-check audit → appends tagged QA/regression matrix to `skills/qa-and-regression.md` → updates `MEMORY.md` with exact counts and `BUG-xxx` entries).
- `skills/design-auditor.md` — Reusable Senior UI/UX Design Auditor skill (asks which module first → zero-omission reference parity, color/contrast lock, international formatting/overflow, micro-states, and multi-campus clarity audit → reports full `BUG-xxx` defect table and syncs `skills/ui-design-standards.md`, `skills/qa-and-regression.md`, and `MEMORY.md`).
- `skills/frontend-developer.md` — Reusable Senior Frontend Developer skill for Next.js App Router + React + TypeScript + Tailwind CSS (`web/`), enforcing locked-snapshot visual parity, modular `M0`–`M8` delivery, typed mock-API adapters, `typecheck + build` gates, and the Dev ↔ QA Agent handoff loop.
