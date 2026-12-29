# UI Design Standards (`skills/ui-design-standards.md`)

> Where this file differs, `CLAUDE.md` wins: no subscription plans or size limits, grace or read-only mode (rules 15, 16); no forced password change; no SMS; one Export button, CSV only; school/person columns left-aligned (rule 6).

> **Locked Visual Reference:** `reference/ilmchain-claude-mockup.html` is the canonical, locked visual baseline. All layout structure, spacing, cards, sidebar, topbar, and refined SaaS aesthetic must be preserved faithfully.

## 1. Core Aesthetic
- **Senior SaaS Restraint:** Clean, high-trust, structured layout. No generic AI gradients, neon clutter, glassmorphism gimmicks, or decorative noise.
- **Motion:** Subtle `150ms–200ms` cubic-bezier transitions for hover, focus, drawer, and tab states.
- **Headings:** Word-by-word capitalized headings (e.g., `Fee Vouchers & Defaulters`, `Daily Diary & Notices`).
- **Tabular Numerals:** Enforce `font-variant-numeric: tabular-nums` on all tables, currency amounts, dates, and KPI cards.
- **Full Responsiveness Across All Screens:** Every page (login, dashboards, KPI grids, charts, tables, drawers, and modals) must adapt cleanly across desktop (`1280px+`), tablet (`768px–960px`), and mobile (`360px–640px`) viewports with zero horizontal overflow and smooth touch-scrollable tables.
- **Global Center-Aligned Tables:** All data table headers (`th`) and cells (`td`) across Ilmchain use clean center alignment (`text-align: center; vertical-align: middle`) with centered inner flex controls.

---

## 2. Locked Typography & Background-Only Color Customization
- **Locked Font Family & Colors:**
  - Display: `'Plus Jakarta Sans', 'Inter', system-ui, sans-serif`
  - Body: `'Inter', system-ui, sans-serif`
  - Mono: `'JetBrains Mono', monospace`
  - Primary text (`#0F172A`), secondary text (`#475569`), and muted text (`#64748B`) are **strictly locked** to guarantee WCAG AA/AAA contrast.
- **Background-Only Color Picker:**
  - Provide **3–4 preset background color options** (e.g., `Slate Mist #F4F6F9`, `Warm Ivory #FAF8F5`, `Cool Sage #F2F6F4`, `Soft Sky #F1F5FA`) plus a **custom background color picker** (`<input type="color">`).
  - Applying a preset or custom color updates **background surfaces only** (`--bg` / login backdrop). Card surfaces (`#FFFFFF`), font families, and font colors remain locked and high-contrast.

---

## 3. Branded Login Pages & Self-Service Profile Panel
- **Super Admin Login (`ilmchain.com/login` — 🔒 LOCKED):**
  - Centered `420px` card over `assets/login-bg.jpg` with navy header (`Ilmchain` + `Super Admin` badge), full-width Email/Password inputs, inline `Show`/`Hide` toggle, and `Ilmchain Platform` footer.
- **Branded School & Campus Logins (`ilmchain.com/[schoolSlug]/login` — 🔒 LOCKED):**
  - Displays the school's **uploaded logo** (with a clean monogram/crest fallback e.g. `BA` when no logo is uploaded), **full school name**, and **active session (`Session 2026–27`)**, with a subtle **`Powered by Ilmchain`** footer note only (no campus dropdown or color picker on the login screen; unique email auto-routes each user to their assigned campus and role).
  - **Synced School Portal Accent Color:** The page background permanently stays our Ilmchain backdrop (`assets/login-bg.jpg` over `#F4F6F9`). Only the **login card header** and **`Sign In` button** change color based on the school's selected theme (**4 curated presets**: `Classic Navy #162B4D`, `Royal Emerald #065F46`, `Oxford Crimson #7F1D1D`, `Deep Indigo #312E81` + **custom color picker**), while keeping card surface (`#FFFFFF`), font family, font weights, and high-contrast text colors strictly locked.
- **User Profile / Account Settings & Logout (All Roles):**
  - Accessible from the top-right signed-in Profile dropdown (`Account Settings` + `Logout`) for `Super Admin` and all school/campus roles.
  - Supports personal self-edit (full name, phone, email, picture upload/remove); for `Executive Principal` / `School Admin`, includes the **School Logo & Portal Accent Color** sync card and a clear **Logout** button returning directly to `ilmchain.com/[schoolSlug]/login`.

---

## 4. Billing States, Feature Toggles & Guidance
- **Billing State Badges & Banners:**
  - `Active`: Green pill (`#ECFDF5` / `#047857`).
  - `Grace Period`: Amber pill + non-blocking top banner (`#FFFBEB` / `#B45309`).
  - `Read-Only Lockout`: Red pill + persistent top lockout banner (`#FEF2F2` / `#B91C1C`); all create/edit/delete/SMS buttons visibly disabled.
- **`ON/OFF` Feature Toggles:**
  - Clear switch controls in Super Admin view; disabled modules are hidden or marked unavailable in school/campus views.
- **"How To Use" Walkthrough Tabs:**
  - Every role dashboard includes a clean `"How To Use"` tab/view explaining key workflows in plain language.
- **Sample Record Cap:**
  - Maximum **3–5 sample records** per module table or list.
- **Super Admin Visual Alignment Verification (All 14 Pages & Sub-Views — 🔒 LOCKED):**
  - Verified against `reference/ilmchain-claude-mockup.html` in `design-preview/super-admin-locked.html`: unified Ilmchain Navy (`#162B4D`) / Blue (`#2563EB`) / Gold (`#FBBF24`) / Emerald (`#059669`) palette, PKR tabular numerals (`tabular-nums`), compact `k` Y-axis chart ticks, `180ms–240ms` staggered animations (reduced-motion safe), plan-specific badges (`Starter`, `Growth`, `Enterprise`), zero role-switcher/demo clutter, and full desktop/tablet/mobile responsiveness.
- **Branded School Login & Executive Principal Visual Alignment Verification (All 8 Surfaces — 🔒 LOCKED):**
  - Verified against `reference/ilmchain-claude-mockup.html` in `design-preview/executive-principal-locked.html`: full responsiveness across desktop (`1280px+`), tablet (`768px–960px`), and mobile (`360px–640px`) with `min-width: 0` grid guards, viewport-clamped dropdowns, clean Issue Details Drawer, 3-level Campus Selector, and synced School Accent Color strictly scoped to login header + `Sign In` button.

---

## 5. Action Button Alignment & Export Naming Standards (All Roles)
- **Uniform Header Action Buttons (`.page-actions`):** Every button in `.page-actions` must share the exact same height (`36px`), padding (`0 14px`), font size (`13.5px`), and vertical center (`align-items: center`). Never mix `32px` `.btn-sm` buttons with `36px` `.btn` / `.btn-primary` buttons in a page header. Enforced globally across all six roles in `web/src/styles/design-fixes.css`.
- **Drawer & Modal Footers (`.d-foot`, `.m-foot`) & Row Actions (`.row-acts`, `.act-cell`):** All action containers must set `align-items: center`; drawer/modal footer buttons normalize to `40px` height; button icons (`svg`, `.ic`) use `flex: none`.
- **Clear, Non-Redundant Export Labels:** Never place duplicate `Export` and `CSV` buttons side-by-side. Use explicit, consistent action labels: **`Export CSV`** (direct download or multi-report CSV modal) and **`Export PDF`** (printable PDF report).
