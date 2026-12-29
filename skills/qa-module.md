# Skill: Module-Level QA Audit (`skills/qa-module.md`)

> Where this file differs, `CLAUDE.md` wins: no subscription plans or size limits, grace or read-only mode (rules 15, 16); no forced password change; no SMS; one Export button, CSV only; school/person columns left-aligned (rule 6).

> **Reusable QA Workflow for Ilmchain (`ilmchain.com`)**  
> **Default Academic Session:** `2026–27` (multi-year, multi-session SaaS)  
> **Scope Guardrail:** Follow the active project phase (do NOT build backend code, API routes, or database schemas/migrations during UI/architecture phases).

---

## Step 1: Always Ask Which Module First (Mandatory Gate)
Whenever the user invokes the `qa-module` skill:
1. **Stop immediately** before reading/editing any module files or running any audit.
2. Ask the user verbatim:
   > *"Which module of Ilmchain do you want me to QA right now?"*
3. **Wait for the user's reply** specifying the target module (e.g., `Super Admin Login`, `Super Admin Overview`, `Schools & Billing`, `Fee Vouchers & Parent SMS`, `Students & Siblings`, `Attendance & Meet Sync`, etc.) before proceeding to Step 2.

---

## Step 2: Zero-Omission UI & Micro-Check Audit
Once the user names the target module, inspect `design-preview/` against `reference/ilmchain-claude-mockup.html` and `ILMCHAIN_BIBLE.md` with **zero skipped or summarized items**. Verify every single applicable item in the checklist below:

1. **Visible UI Elements & Micro-Checks:**
   - Every heading (word-by-word capitalized), subtitle, label, badge, KPI card (`tabular-nums`), table column, empty state, banner, modal, drawer, and toast.
   - Every input field (alignment, full-width consistency, placeholder, validation, password Show/Hide toggle where applicable, Enter-key submission).
   - Every button (enabled/disabled states, hover/focus `150ms–200ms` transitions, exact click handler behavior — watch for global submit/click interceptors).
2. **`ON/OFF` Feature Toggles:**
   - Verify toggle state visibility, persistence, and disabled-module behavior.
3. **Billing States (`Active`, `Grace Period`, `Read-Only Lockout`):**
   - `Active`: Full read/write access.
   - `Grace Period`: Amber warning banner, full access intact.
   - `Read-Only Lockout`: Red lockout banner; all create, edit, delete, and SMS/mutation actions visibly disabled.
4. **Background-Only Color Theme Lock:**
   - 3–4 preset background color options + custom background color picker affect **background surfaces only** (`--bg`).
   - Font family (`Plus Jakarta Sans` / `Inter` / `JetBrains Mono`) and font colors (`#0F172A`, `#475569`, `#64748B`) remain strictly locked and high-contrast.
5. **Profile Self-Edit & Logout Inside Profile:**
   - Accessible to the signed-in role (`Super Admin`, `Executive Principal`, `School Admin`, `Accountant`, `Teacher`, `Parent / Student`).
   - Editable personal fields (full name, phone/contact, avatar/photo) with immutable `role`, `school_id`, and `campus_id` boundaries.
   - Clear **Logout** button inside Profile routing back to `/login` (`Super Admin`) or `/[schoolSlug]/login` / `/[schoolSlug]/[campusSlug]/login` (school/campus users).
6. **"How To Use" Walkthrough Tabs:**
   - Present, accurate, and tailored to the active role/module.
7. **Sample Record Cap:**
   - Strictly **3–5 sample records** per module table/list.
8. **Route / Slug, Role / Campus Scope & Responsiveness Across All Screens:**
   - Routes: `ilmchain.com/login`, `ilmchain.com/[schoolSlug]/login`, `ilmchain.com/[schoolSlug]/[campusSlug]/login`.
   - Roles & Campuses: `Super Admin`, `Executive Principal`, `School Admin`, `Accountant`, `Teacher`, `Parent / Student` across `Campus 1, 2, 3`.
   - **Mandatory Live Responsiveness Check (`1280×800` Desktop · `768×1024` Tablet · `375×812` Mobile):** Never rely on CSS inspection alone — run a live headless Chromium viewport audit across every view/tab/sub-view of the audited module at `1280×800`, `768×1024`, and `375×812` verifying:
     - `document.documentElement.scrollWidth <= window.innerWidth` (`0px` horizontal page overflow on every view)
     - No `.card`, `.stats`, `.page-head`, `.toolbar`, modal, or drawer overflows the viewport width
     - Clean grid stacking (`.sg-grid-3`, `.sg-grid-2`, `.ad-kpi-grid`, KPI grids), readable charts/axes, touch-scrollable tables (`.table-wrap`), mobile sidebar drawer + bottom nav, and properly aligned 1-col modals/drawers on mobile
     - Report exact live pass/fail results per viewport (`Desktop-1280`, `Tablet-768`, `Mobile-375`) in the QA summary, and log any overflow as a `BUG-xxx`.
   - Visual fidelity check against `reference/ilmchain-claude-mockup.html` (locked visual baseline).

---

## Step 3: Append Full QA Scenarios & Regression Matrix (`skills/qa-and-regression.md`)
Append a dedicated section for the audited module to `skills/qa-and-regression.md` covering **all** categories below, tagging **every single test case** with either `[Checkable Now in UI Preview]` or `[Check Later on Full Backend/RLS/Server Guards]`:

- **Positive Flows** (happy-path user actions, direct role routing, valid saves)
- **Negative / Invalid Inputs** (missing required fields, malformed email/phone/amounts, duplicate slugs)
- **Empty & Error States** (zero records, disabled feature toggle fallback, graceful error toasts)
- **Boundary & Overflow Cases** (long names/text truncation, 3–5 record cap, responsive narrow widths, large numeric values)
- **Role Permission Boundaries** (e.g., `Executive Principal` read-only oversight, `Parent / Student` self-linked children only, profile immutability of `role`/`school_id`/`campus_id`)
- **Cross-Campus Isolation (`school_id` + `campus_id` + PostgreSQL RLS)** (actions in `Campus 1` never read, overwrite, update, or delete `Campus 2` or `Campus 3`)
- **`Read-Only Lockout` Enforcement** (UI disabled + server-side mutation rejection)
- **`ON/OFF` Feature Toggle Enforcement** (UI hidden/blocked + server-side route rejection)
- **Full Responsiveness Across All Screens (`1280px+` Desktop · `768px–960px` Tablet · `360px–640px` Mobile)** (zero horizontal page overflow, responsive grid/card stacking, mobile sidebar drawer & dropdown bounds, readable charts/axes, touch-scrollable tables, and tappable forms/drawers)
- **Regression Lock Cases** (linked to any `BUG-xxx` logged during this audit)

---

## Step 4: Update `MEMORY.md` & Report Exact Counts
1. Record in `MEMORY.md`:
   - Module audited and audit status.
   - Exact count of **UI elements inspected**.
   - Exact count of **QA test cases appended** (broken down by `[Checkable Now in UI Preview]` vs. `[Check Later on Full Backend/RLS/Server Guards]`).
   - Any newly discovered or fixed `BUG-xxx` items in the `BUG-xxx` table.
2. Present a clear summary to the user showing what was audited, what was saved, the exact counts, and ask:
   > *"What would you like to do next?"*
