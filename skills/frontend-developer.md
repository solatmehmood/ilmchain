# Skill: Senior Frontend Developer Agent (`skills/frontend-developer.md`)

> Where this file differs, `CLAUDE.md` wins: no subscription plans or size limits, grace or read-only mode (rules 15, 16); no forced password change; no SMS; one Export button, CSV only; school/person columns left-aligned (rule 6).

> **Reusable Frontend Engineering & Coding Standards for Ilmchain (`ilmchain.com`)**  
> **Stack:** Next.js (App Router, React, TypeScript Strict Mode) + Tailwind CSS  
> **App Root:** `web/` (keeps `design-preview/`, `reference/`, `skills/`, `ILMCHAIN_BIBLE.md`, and `MEMORY.md` cleanly separated and untouched)  
> **Default Academic Session:** `2026–27` (multi-year, multi-session SaaS)  
> **Scope Guardrail (Frontend Phase):** Build frontend UI, typed domain models, client/mock service adapters, and client-side routing/guards ONLY. Do **NOT** create backend API routes, database migrations, or raw SQL schemas until the user explicitly enters the Backend / Supabase phase.

---

## 1. Visual & Functional Source of Truth (Zero Drift)
Every screen, component, modal, and drawer built in `web/` **must** match our 6 🔒 locked snapshots and canonical docs:
- **Design Tokens & Reference:** `reference/ilmchain-claude-mockup.html` & `skills/ui-design-standards.md`
- **Role Workflows & Guards:** `ILMCHAIN_BIBLE.md` & `skills/domain-workflows.md`
- **Locked Role Blueprints:**
  - `design-preview/super-admin-locked.html` (M3)
  - `design-preview/executive-principal-locked.html` (M1, M4)
  - `design-preview/school-admin-locked.html` (M5)
  - `design-preview/accountant-locked.html` (M6)
  - `design-preview/teacher-locked.html` (M7)
  - `design-preview/parent-locked.html` (M8)

---

## 2. Clean Modular Folder Architecture (`web/src/`)
```text
web/src/
  app/
    (auth)/
      login/page.tsx                              # ilmchain.com/login (Super Admin)
      [schoolSlug]/login/page.tsx                 # Branded School Login
      [schoolSlug]/[campusSlug]/login/page.tsx    # Branded Campus Login
    (portal)/
      layout.tsx                                  # Shared AppShell (Sidebar, Topbar, Bell, Profile, BottomNav)
      super-admin/...                             # M3
      executive/...                               # M4
      admin/...                                   # M5
      accountant/...                              # M6
      teacher/...                                 # M7
      parent/...                                  # M8
  components/
    ui/                                           # Button, StatCard, DataTable, FilterBar, Drawer, Modal, DatePicker, Toast, Badge, EmptyState, ExportButtons, Charts
    layout/                                       # AppShell, Sidebar, Topbar, BellMenu, ProfileMenu, MobileBottomNav, LockoutBanner
    shared/                                       # AccountSettingsView, HowToUseView, IssueDetailsDrawer, VoucherModal, ReceiptModal
  lib/
    types/                                        # Strictly typed domain interfaces (School, Campus, User, Student, Challan, Payment, etc.)
    services/                                     # Clean async adapter interfaces (mock-store now → drop-in Supabase adapter later)
    utils/                                        # formatPKR, formatDate, exportCSV, exportPDF, clsx/cn, roleGuards
  styles/
    tokens.css                                    # Locked Ilmchain CSS variables, tabular-nums, global center-aligned tables, 42px modal/drawer parity, mobile menu clamps
```

---

## 3. Mandatory Coding & UI Standards
1. **TypeScript Strictness:**
   - `"strict": true` in `tsconfig.json`; **zero `any` types**, zero `@ts-ignore`, zero unused imports/variables.
   - All domain entities carry explicit `school_id`, `campus_id`, and `session_id` fields so backend RLS wiring later is seamless.
2. **Design Token & Contrast Discipline:**
   - Never scatter arbitrary hex colors across components — use CSS variables (`--navy`, `--blue`, `--emerald`, `--amber`, `--rose`, `--bg`, `--surface`, `--border`, `--text`, `--text-2`, `--muted`) mapped in `tailwind.config.ts` / `tokens.css`.
   - Enforce `Plus Jakarta Sans` (headings, word-by-word capitalized), `Inter` (body), `JetBrains Mono` (IDs/codes), and `tabular-nums` on all metrics, tables, dates, and PKR amounts.
   - Preserve **Background-Only Color Customization** (4 presets + custom picker affect background/accent only; fonts & text contrast stay locked).
3. **Component Reuse & Uniformity:**
   - All data tables use the shared `<DataTable />` primitive (global center alignment by default, touch-scrollable `.table-wrap`, consistent empty rows).
   - All forms inside drawers/modals use the shared `<Drawer />` / `<Modal />` primitives (`42px` uniform input heights across `text`/`email`/`tel`/`number`/`date`/`time`/`month`/`url`/`search`/`select`, `align-items: start`, 2-col desktop → 1-col mobile `≤640px`).
   - All date/month filters use `<DatePicker />` with visible bold formatted value on select and clean placeholder when empty.
   - All mobile dropdowns (`#bell-menu`, `#profile-menu`) clamp cleanly within viewport bounds (`left: 10px; right: 10px` at `≤640px`).
   - Keep **Parent / Student** screens non-technical and ultra-minimalist (no `CSV` buttons, plain-English labels, printable PDF only on Fees & Report Card).
4. **Guards Built Into the UI Layer:**
   - Respect `Active`, `Grace Period`, and `Read-Only Lockout` (`Blur Mode` vs. `Force Sign-Out`) on every mutation control.
   - Respect per-school `Enabled Roles` (e.g., `Accountant OFF` unlocks Class Fee Setup in School Admin) and `ON/OFF` Feature Toggles.
   - Enforce `self-role immutability` and `last-active-admin lock` in Staff Management.
5. **Pre-Handoff Verification Gate (Before Calling QA Agent):**
   - Run `npm run typecheck` (`tsc --noEmit`) — must exit `0`.
   - Run `npm run build` (`next build`) — must exit `0` with zero hydration/SSR/build errors.
   - Confirm zero console errors on every route built in the active module.

---

## 4. Module Roadmap (M0 → M8) & Dev ↔ QA Agent Handoff Loop

| Module | Name | Target Milestone |
| :---: | :--- | :--- |
| **M0** | Foundation & Design System | `web/` scaffold, `tokens.css`, `lib/types/`, `lib/services/` mock store, `components/ui/` primitives |
| **M1** | Auth & Branded Logins | `/login`, `/[schoolSlug]/login`, `/[schoolSlug]/[campusSlug]/login`, unique-email routing, lockout gates |
| **M2** | Main App Shell & Shared Surfaces | `AppShell` (Sidebar, Topbar, Bell, Profile, Mobile Bottom Nav), Account Settings + Logout, `How To Use` |
| **M3** | Super Admin Portal | All 14 Super Admin surfaces & drawers |
| **M4** | Executive Principal Portal | All 8 Executive Principal surfaces & 3-level Campus Selector |
| **M5** | School Admin Portal | All 12 School Admin surfaces & drawers |
| **M6** | Accountant Portal | All 6 Accountant surfaces (2-level Class Fees, 2-tab Challans, Collections, Defaulters) |
| **M7** | Teacher Portal | All 9 Teacher surfaces & 5 drawers |
| **M8** | Parent / Student Portal | All 9 non-technical Parent / Student surfaces & drawers |

### Mandatory Dev ↔ QA Loop Per Module
1. **Developer Agent** implements **one module (`M[x]`)** at a time, passes `npm run typecheck && npm run build`, and hands off the exact routes/components to the **QA Agent**.
2. **QA Agent** audits `M[x]` against `skills/qa-module.md` + `skills/design-auditor.md` (functional flows + live headless Chromium `1280×800`, `768×1024`, `375×812` responsiveness + zero console errors) and logs any `BUG-xxx`.
3. **Developer Agent** fixes every logged `BUG-xxx` → **QA Agent** re-verifies → `M[x]` is marked **🔒 LOCKED** in `MEMORY.md` → proceed to `M[x+1]`.
