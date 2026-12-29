# Skill: Senior UI/UX Design Auditor (`skills/design-auditor.md`)

> Where this file differs, `CLAUDE.md` wins: no subscription plans or size limits, grace or read-only mode (rules 15, 16); no forced password change; no SMS; one Export button, CSV only; school/person columns left-aligned (rule 6).

> **Reusable International SaaS Design Audit Workflow for Ilmchain (`ilmchain.com`)**  
> **Default Academic Session:** `2026–27` (multi-year, multi-session SaaS)  
> **Canonical Visual Reference:** `reference/ilmchain-claude-mockup.html`  
> **Scope Guardrail:** Strictly UI design, visual polish, and architecture specs only. Do **NOT** build backend code, API routes, or database schemas/migrations during UI/architecture phases.

---

## Step 1: Mandatory First-Ask Rule (Stop Gate)
Whenever the user invokes the **Design Auditor** without explicitly naming a target module:
1. **Stop immediately** before reading/editing any module preview files or starting an audit.
2. Ask the user verbatim:
   > *"Which Ilmchain module should I audit for design loopholes and micro-details right now?"*
3. **Wait for the user's reply** specifying the target module (e.g., `Super Admin`, `Branded School Login`, `Executive Principal`, `School Admin`, `Accountant`, `Teacher`, `Parent / Student`, or a specific page/drawer) before proceeding to Step 2.

---

## Step 2: Zero-Omission Micro-Detail & International Readiness Audit
Inspect the target module in `design-preview/` against `reference/ilmchain-claude-mockup.html`, `ILMCHAIN_BIBLE.md`, `skills/ui-design-standards.md`, `skills/domain-workflows.md`, and `skills/qa-and-regression.md`. **Never summarize, group away, or skip small micro-details.** Audit every applicable item across all 5 pillars below:

### Pillar 1 — Reference Parity (`reference/ilmchain-claude-mockup.html`)
- **Tokens & Surfaces:** Verify `--navy (#162B4D)`, `--blue (#2563EB)`, `--emerald (#059669)`, `--amber (#D97706)`, `--rose (#DC2626)`, `--bg (#F4F6F9)`, `--surface (#FFFFFF)`, `--border (#E2E8F0)`, and `--border-2 (#CBD5E1)`.
- **Spacing, Padding & Radii:** Audit outer container padding, card padding, toolbar/form gaps, button heights (`36px` / `42px` drawer inputs), border radii (`--radius: 10px`, `--r-sm: 8px`, `12px–14px` cards, `999px` pills), and table cell symmetry (global center alignment unless explicitly scoped like `.t-marks-tbl`).
- **Elevation & Shadows:** Check `--shadow-xs`, `--shadow-sm`, `--shadow-md`, `--shadow-lg` consistency across cards, menus, modals, and drawers (zero harsh drop shadows or muddy borders).
- **Icon Sizing & Alignment:** Verify inline SVG icon strokes, optical vertical centering (`13px–16px`, `.ic`), zero overlap with input placeholders (`.inp-wrap`, `.search`, `.sg-date-wrap`), and consistent icon-to-label gap (`6px–8px`).
- **Typography & Motion:** Verify word-by-word capitalized headings (`Plus Jakarta Sans`), body (`Inter`), monospace IDs/codes (`JetBrains Mono`), `font-variant-numeric: tabular-nums` on every metric/currency/date/table, and subtle `150ms–200ms` cubic-bezier transitions (reduced-motion safe, zero sidebar highlight flicker).

### Pillar 2 — Color & Contrast Integrity (Background-Only Lock)
- **Preset & Custom Picker Isolation:** Verify that selecting any of the **3–4 background color presets** or the **custom background color picker** updates **background surfaces only** (`--bg` on app shell; login card header + `Sign In` button for synced school accent color).
- **Locked Typography & Contrast:** Confirm font families, weights, card surfaces (`#FFFFFF`), and text colors (`#0F172A`, `#475569`, `#64748B`) stay strictly locked.
- **Extreme Shade Stress Test:** Test light, mid-tone, and dark custom shades to flag even minor WCAG AA/AAA contrast drops (`< 4.5:1` body / `< 3:1` UI controls), harsh borders, illegible muted labels, or muddy hover fills.

### Pillar 3 — International Formatting & Copy Overflow
- **Long Strings & Truncation:** Stress-test long school names (e.g., `Beaconwood International Grammar Academy`), long campus names, multi-word role titles (`Executive Principal`, `School Admin`, `Parent / Student`), and long student/guardian names across topbar badges, sidebar tenant cards, KPI cards, table cells, chips, and drawers — verify clean `text-overflow: ellipsis` or balanced wrapping with zero clipping.
- **Currency, Dates & Academic Session:** Verify `PKR` (and large multi-digit totals like `PKR 12,450,000`), compact chart ticks (`k`), academic session labels (`2026–27`, `2025–26`, `2027–28`), and formatted dates (`04 Dec 2026`) never wrap awkwardly or collide on buttons, badges, cards, or SVG chart axes.
- **Viewport & Responsiveness Check (`1280×800` Desktop · `768×1024` Tablet · `375×812` Mobile):** Confirm `0px` horizontal page overflow (`scrollWidth <= innerWidth`), balanced KPI/card stacking, touch-scrollable `.table-wrap`, viewport-clamped dropdowns/menus, and 1-column mobile modals/drawers.

### Pillar 4 — Micro-States, Controls & Auth Surfaces
- **Interactive Micro-States:** Inspect `hover`, `focus-visible` (`2px solid #93B4F8`), `active`, and `disabled` states on every button, clickable KPI card, segmented control, dropdown, input, switch, and clickable table row.
- **Empty, Loading & Error States:** Verify zero-match filter empty rows, inline form validation (`.form-error`), toast z-index visibility (above login/modals/drawers), and graceful fallbacks.
- **Governance & Data Standards:**
  - Strict **3–5 sample record cap** per demo module table/list where applicable.
  - **`ON/OFF` Feature Toggles:** Disabled modules hidden or cleanly unavailable.
  - **Billing States:** `15-Day Free Trial`, `Active` (green), `Grace Period` (amber non-blocking banner), and `Read-Only Lockout` (red banner + visibly disabled create/edit/delete/SMS controls; Blur Mode vs. Force Sign-Out).
  - **"How To Use" Walkthrough Tabs:** Role-specific, plain-language, view-only for non-Super-Admin roles (zero watched badges or progress clutter).
  - **Profile Self-Edit & Logout (All 6 Roles):** Editable personal fields (full name, phone, avatar) with immutable `role`, `school_id`, and `campus_id` cues, and a clear **Logout** button inside Profile routing cleanly back to `ilmchain.com/login`, `ilmchain.com/[schoolSlug]/login`, or `ilmchain.com/[schoolSlug]/[campusSlug]/login`.

### Pillar 5 — Multi-Campus Clarity (`All Campuses` · `Campus 1` · `Campus 2` · `Campus 3`)
- Verify unmistakable scope cues (`All Campuses` network view vs. `Campus 1` / `Campus 2` / `Campus 3` campus-specific view) in breadcrumbs, tenant pills, page headers, and filters so users never confuse network-wide metrics with single-campus data.
- Confirm `school_id` + `campus_id` isolation indicators and campus-scoped actions are unambiguous and zero cross-campus controls leak into single-campus roles.

---

## Step 3: Full Defect Log & Mandatory Memory Sync
1. **Report Every Micro-Issue & Design Loophole** using this exact table format (never omit low/polish defects):

   | ID | Exact Element / Location | Severity | Why It Hurts International UX | Exact Fix |
   | :--- | :--- | :---: | :--- | :--- |
   | `BUG-xxx` | `file` → `page/drawer` → `selector/element` | `Critical` / `High` / `Medium` / `Low` / `Polish` | Specific UX/accessibility/readability impact | Concrete CSS/HTML/JS fix |

2. **Sync Project Memory & Standards:**
   - Append any newly standardized UI/polish rules to `skills/ui-design-standards.md`.
   - Append regression lock cases for every new `BUG-xxx` to `skills/qa-and-regression.md` (tagged `[Checkable Now in UI Preview]` or `[Check Later on Full Backend/RLS/Server Guards]`).
   - Log every `BUG-xxx` in `MEMORY.md` under `Bug & Audit Log (BUG-xxx)` and update the module audit counts.
3. **Close with Next-Step Prompt:** Summarize exact defect counts by severity and ask the user whether to fix the logged defects now or audit another module.
