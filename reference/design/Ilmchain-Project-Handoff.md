# Ilmchain — Project Handoff (For An LLM Assistant)

> **Purpose of this file:** give a new AI assistant everything it needs to understand and keep developing the Ilmchain prototype without re-asking the owner. Read it fully before changing the code.

---

## 1. What Ilmchain Is

- **Ilmchain** is the owner's **multi-tenant, cloud SaaS school-management platform**.
- Schools subscribe monthly. Each school (tenant) can be **single-campus** or a **multi-campus network** (e.g. 3, 5 or 15 campuses).
- The deliverable so far is **one self-contained, interactive HTML prototype**: `ilmchain-claude-mockup.html` (~8,400 lines, ~860 KB, vanilla HTML/CSS/JS, no build step, no framework, no backend).
- All data lives **in memory**. **Reset Demo** rebuilds the sample data from scratch.
- Demo school: **Beaconwood Academy**, Session **2026–27**, portal address **`campusgrid.app/beaconwood`**. Demo "today" is **Friday 04 Dec 2026, 10:20 am** (`TODAY = '2026-12-04'`, `DEMO_NOW = '10:20'`).
- Currencies: school fees in **PKR**; Ilmchain subscriptions in **USD**.

### Owner's standing preferences (follow these)

1. **Always reply in English**, even when the owner writes in Hindi or Urdu.
2. **Maintain one file only:** `ilmchain-claude-mockup.html`, with every role in it and a role dropdown in the header. Do not create separate per-role mockups.
3. **Design quality:** elegant, minimalist, highly professional SaaS look that reads as built by a senior designer and developer. No clutter, no "AI-slop" decoration.
4. **Title Case** on every heading, sub-heading, card title, drawer and modal title, sidebar item, tab, button, filter label, status badge and table column header. Descriptions and helper sentences use normal sentence case (decided in the latest round).
5. **Sample data:** 3–5 records per module, list or table, with consistent cross-references.
6. **Workflow the owner likes:** analyse one role page by page, report problems and suggestions (P1 bugs, P2 usability, P3 new features), then implement after approval.

---

## 2. Role Hierarchy

```
Ilmchain Platform ── Super Admin (Hamza Raza)                         [platform level]
   └── School / Tenant: Beaconwood Academy (campusgrid.app/beaconwood)
         └── CEO / Group Principal (Prof. Saima Rehman)                  [all campuses]
               ├── DHA Campus     — Campus Admin: Dr. Nadia Karim        [live demo campus]
               ├── Clifton Campus — Campus Admin: Mr. Faisal Qureshi     [summary data]
               └── Gulshan Campus — Campus Admin: Ms. Hina Javed         [summary data]
                     each campus → Accountant / Cashier · Teachers · Parents (View-Only)
```

| Role key | Label | Demo person | Scope |
|---|---|---|---|
| `superadmin` | Super Admin | Hamza Raza | Whole platform, all schools |
| `group` | CEO / Group Principal | Prof. Saima Rehman | All campuses of Beaconwood |
| `admin` | Campus Admin | Dr. Nadia Karim (Campus Principal · DHA Campus) | DHA Campus |
| `accountant` | Accountant | Bilal Ahmed (Cashier · DHA Campus) | DHA Campus fees |
| `teacher` | Teacher | Ms. Sarah Ahmed | Class One-A (class teacher) + Prep-A (English) |
| `parent` | Parent | Imran Malik | Two children: Ayaan (Class One-A) and Zoya (Nursery-A) |

- The role switcher in the header changes `state.role` and re-renders.
- **Demo sign-in accounts** (Dr. Nadia Karim, Bilal Ahmed, Ms. Sarah Ahmed) can be edited but **not deleted, renamed or replaced**, so their panels keep working.

---

## 3. Pages Per Role

Each page is a renderer `P['page-id'] = () => htmlString`. Navigation is defined in `NAV[role]`; items with `f:'moduleKey'` are hidden when that module is OFF.

### Super Admin (`sa-*`)
| Page | What it does |
|---|---|
| `sa-schools` **Schools And Billing** | KPIs (MRR, Active Schools, Outstanding Invoices, Students On Platform); Subscription Revenue chart (invoiced vs collected) + contract value by status + MRR explanation; **Needs Attention** list (grace, lockout, near plan limit, purge soon); schools table (School + `campusgrid.app/slug`, Plan, Students with plan-limit bar, Campuses, Next Invoice, Status badge, Modules/Edit/Delete); **Plans And Pricing** (editable price, student limit, description). Mobile: rows become cards. |
| `sa-features` **Feature Toggles** | School list; **Apply To** scope = Whole School or one campus; modules grouped (Finance, Academics, Communication, Families And Campuses, Help), collapsible and searchable; "Used by" role chips; plan-locked modules ("Not In Starter Plan"); Enable All / Disable All (Disable needs confirmation); Live Preview with a "Preview As" role dropdown. |
| `sa-billing` **Billing And Lockout Rules** | Billing day, payment terms, grace window, auto-lockout, lockout behaviour (Read-Only vs Full Suspension), parent access during lockout, reminder emails; billing timeline; Impact Today; **School Exceptions** (per-school grace days); **Reminder Email Preview**. Changes are drafted, then saved through a save bar. |
| `sa-deleted` **Deleted Schools** | 30-day retention countdown, Restore, **Download Data Archive** (CSV), Delete Forever (type the school name to confirm); rows purging within 7 days are highlighted. |
| `sa-guides` **How To Use** | Video guides for every role (managed by Super Admin), role dropdown, page-style thumbnails, **Guide Engagement By Role** table (sample numbers). |
| School drawer | Tabs: Billing And Subscription · Modules · **Campuses** (add/edit campuses). Status changes need confirmation. Edit mode includes the subdomain field and portal login preview. |
| Add School drawer | Name, **subdomain** (auto-suggested, live availability check), city, country, admin email, plan, students, payment method, initial status, **Campus Setup** (Single Campus / Multi-Campus Network with 2–30 campuses), portal login preview. |
| Header workspace switcher | Defaults to "Ilmchain Platform · campusgrid.app"; choosing a school shows `campusgrid.app/<slug>`. |

### CEO / Group Principal (`gp-*`)
| Page | What it does |
|---|---|
| `gp-overview` **All Campuses** | KPIs across campuses; one card per campus (students, term attendance, fee %, open issues, weekly attendance sparkline, December collection bar, Inspect / Campus Admin Panel); charts (fee collection, term attendance vs 90% target, OpEx/CapEx spending); **Campus Comparison** table (filter: All, Academics, Finance, Operations; best value ticked); org chart (Platform → CEO → Campus Admins → staff counts). |
| `gp-campus` **Campus Selector** | Chips (up to 6) or dropdown (for 15+ campuses) to pick a campus; campus hero (head, contact, KPIs, Manage Staff, Open Campus Admin Panel for DHA); tabs: **Results, Attendance, Fees, Expenses (OpEx vs CapEx), Test Reports, PTMs, Complaints**. Charts sit beside compact summary tables (charts capped at about 240px tall). A tab shows "turned off" if that module is off for the campus. |
| `gp-staff` **Staff Directory** | Every Campus Admin, Accountant and Teacher across campuses. Campus Admin cards (Edit / Replace / Assign); search, campus filter, role filter; a table per campus; **Add / Edit / Move / Delete (with Undo) / Replace Campus Admin**; Export. |
| `gp-guides` **How To Use** | Role guides. |

### Campus Admin (`ad-*`, DHA Campus)
Overview And Session (live dashboard: profile, academic year ring, KPIs, attendance trend, fee chart, enrolment, student mix, inbox, spending, staff) · School Setup (session, classes and sections, staff add/edit/delete) · Students And Admissions (filters, profile drawer, admit) · Sibling Links (families, shared parent login, sibling discount) · Online Classes (Zoom/Meet, host monitoring, auto-attendance logs) · Test Schedule (master schedule, clash warnings) · Test Reports · Parent Meetings (PTM) · School Reports (operational reports) · Expenses And Assets (**OpEx strictly separate from CapEx / assets**) · Complaints And Feedback inbox (replies, status, templates) · How To Use.

### Accountant (`ac-*`)
Overview (activity feed, KPIs, collection by class) · Class Fees (pick a class, see students and fee status, generate vouchers, export per class or all) · Fees And Challans (class, date, status filters, grouping, bulk generation) · Collections And Receipts (full/partial payments, printable receipt, current-month outstanding) · Defaulters List · How To Use. No PTM pages.

### Teacher (`t-*`)
Overview · Daily Attendance · Daily Diary And Notices · **Online Classes** (schedule a class for own classes, auto-attendance log) · **Test Schedule** (schedule/edit tests for own classes) · Exam Marks · Feedback To School · Parent Meetings · How To Use. Handles multiple classes and subjects (`state.teaching`).

### Parent (`p-*`, view-only)
My Children (multi-child switcher bar) · Fees And Receipts · Daily Diary And Notices · **Online Classes** (live "Join Class", child's join status) · **Tests And Results** (upcoming tests, scores vs class average) · Report Card · Complaints And Feedback · Parent Meetings (child names shown) · How To Use.

---

## 4. Modules And Feature Toggles

There are 14 module keys (`MODULES`):

`fees` Fees & Challans · `attendance` Attendance · `diary` Daily Diary & Notices · `exams` Examinations · `expenses` Expenses & Assets · `complaints` Complaints & Feedback · `siblings` Sibling Linking · `online` Online Classes & Auto-Attendance · `testsched` Test Schedule · `testreports` Test Reports · `ptm` Parent-Teacher Meetings · `guides` How to Use Guides · `campuses` Multi-Campus Oversight · `portal` Parent Portal

**How a module's availability is decided:**
- `feat(k)` is **school-level ON** *and* **not switched off for the active campus** (`activeCampus().features[k] !== false`). The active campus is DHA.
- `cfeat(c, k)` checks the same thing for any campus (used by the CEO pages).
- `sfeat(k)` checks the school level only.
- **Plan entitlement:** `PLAN_LOCK = {Starter:['expenses','online','testreports'], Growth:[], Enterprise:[]}`. Locked modules cannot be switched on; `enforcePlan(x)` turns them off on seed, on plan change and on school creation.
- `portal` OFF hides the Parent role entirely. `campuses` OFF hides the CEO pages.

---

## 5. Billing, Status And Lockout Rules

- Plans (`PLANS`, editable in the UI and restored by Reset): **Starter $149** (≤300 students), **Growth $299** (≤800), **Enterprise $599** (unlimited).
- Invoices are issued on the billing day (default the 1st). Payment terms: due on issue, Net 7 or Net 15.
- **Statuses:** `Active` → `Grace` (shown as "Grace Period"; full access plus warning banner, default 5 days) → `Locked` (shown as "Read-Only Lockout").
- `billInfo(x)` returns outstanding amount, days overdue, recommended status and lock date. It uses the school's `graceDays` exception if one exists (Northfield has 14 days).
- **Lockout enforcement:** while the tenant is Locked, `guard()` blocks every write action in all school roles (toast "Action blocked — read-only lockout"). Viewing still works, and parents keep view access if that rule is on.
- MRR = Active + Grace schools; Locked schools are excluded until they pay.
- Status changes from the drawer require a confirmation modal. "Apply" on the recommendation is direct.

---

## 6. Data Model (`state`, built by `seed()` + `addonSeed()`)

Records are capped at 3–5 per module.

- `schools[]`: `{id, name, slug, city, country, plan, students, admin, status, features{}, invoices[], log[], method, since, campuses[], graceDays?, graceReason?}`
  - 5 live schools: Beaconwood (Growth, 3 campuses), Northfield (Enterprise, 5 campuses), Cedar Hill (Enterprise, Grace), Riverside (Starter, 2 campuses), Al-Noor (Starter, Locked).
  - Campus object: `{id:'1-DHA', code, name, area, head, email, phone, opened, status:'Active'|'Setting Up', features:{} (campus overrides), live:true|false, m:{summary data}|null, people:[staff]}`.
  - Only `1-DHA` is `live` and uses the full `state` data. Clifton and Gulshan carry `CAMPUS_DATA` summaries (results, tests, expenses, PTMs, complaints, attendance weeks, fee months) and `people` (4 staff each).
- `deleted[]`: 3 deleted schools with retention dates.
- `billing`: global rules.
- **DHA campus data:**
  - `students`: 5 — Ayaan Malik and Hamza Tariq (Class One-A), Eman Raza (Class One-A), Ahmed Raza (Prep-A), Zoya Malik (Nursery-A).
  - `families`: Malik (Ayaan + Zoya) and Raza (Eman + Ahmed).
  - `staff`: 5 — Campus Admin, Accountant, 3 Teachers.
  - `classes`: Nursery-A, Prep-A, Class One-A. `teaching{}` maps teacher → `[{cls, subjects}]`.
  - `challans`: Nov + Dec, 5 per month, `payments` 5. Defaulters: Hamza (unpaid), Eman and Ahmed (partial).
  - `attendance{'cls|date': {sid:'P'|'A'|'L'|'Lv'}}` from 01 Oct; `marks{'term|cls|subject': {sid:{w,p}}}`.
  - `tests` 5 (2 scored, 3 upcoming); `online` 5 (ended, live, host missing, upcoming); `ptms` 5; `complaints` 5; `expenses` 5 (2 CapEx with asset tags, 3 OpEx); `diary` 5; `events` 5; `guides` 4–5 per role.
- `ui`: view state (current page per role, filters, selections), created by `initUI()`.

---

## 7. Technical Architecture (How The Code Works)

- **Single `<script>`**, global functions; event delegation only (no inline handlers):
  - `A[action](el, e)` ← clicks on `[data-action]`
  - `CH[name](el)` ← `change` on `[data-change]`
  - `IN[name](el)` ← `input` on `[data-input]`
  - `SUB[name](form, data)` ← submit of `form[data-submit]`, triggered by a capture-phase click on `button[type=submit]` (works inside sandboxed iframes)
- **Render pipeline:** `render()` → header, sidebar, mobile bottom nav, ticker → `P[page]()` → `hydrateIcons`, `toneAvatars`, `headIcons`, `injectExport(page)`, `injectChildBar(page)`, `titleFix(...)` → `afterRender` (count-up numbers, charts).
- **Main helpers:**
  - Overlays: `openDrawer({title,sub,body,foot})`, `openModal({...,width})`, `toast(msg, kind, {label,action}, desc)`.
  - Forms and controls: `formError(form,msg)`, `guard()`, `btnW(action,label,cls,attrs)` (write buttons), `field/fieldDiv/sel/segx/segSet`.
  - Display: `stat(label,value,sub)` with an icon map in `STAT_META`, `head(title,sub,actions)`, `badge(text,kind)`, `person(name,sub)`, `roleBadge`.
  - Formatting: `money()` (PKR), `usd()`, `fdate/fshort/monthLabel`.
  - Charts: `colChart`, `lineChart`, `donutChart` (SVG with hover tooltips); validated series colours `SER = {a:'#2B4DB3', b:'#D97706'}`.
  - Export: `dlCSV(name, rows)` plus `EXPORTS` and `PAGE_EXPORT` (adds an Export button to page headers).
- **Title Case layer:** CSS `text-transform: capitalize` on label classes; `titleFix()` turns " & " into " And " in labels and fixes "1 students" → "1 student". Descriptions are excluded.
- **Mobile:** hamburger sidebar plus a bottom nav (`BNAV`, `SHORT` labels); breakpoints at 1100px and 760px; tables turn into cards where needed.
- **Accessibility and motion:** focus rings, ARIA roles on switches and tabs, `prefers-reduced-motion` respected; transitions 180–260ms `cubic-bezier(.22,1,.36,1)`.

---

## 8. Design System (Latest)

- **Palette (school):**
  - Navy `#0E1F3D` (sidebar, primary buttons), navy-2 `#16294D`, navy-3 `#21386A`.
  - Gold `#C9972F` / `#A8792A` (active-nav marker, accents, "Most Popular"), gold-soft `#FBF6EA`.
  - Canvas `#F5F6F8`, surface `#FFFFFF`, border `#E4E7EC` / `#D0D5DD`.
  - Text `#101828`, secondary `#475467`, muted `#667085`.
  - Status: green `#067647`, amber `#B54708`, red `#B42318` (always with a label, never colour alone).
- **Type:** Inter (UI) and Plus Jakarta Sans (headings), 400–700 weights only (no 800). Page title 26px/700, card title 15px/600, KPI value 26px/700 tabular numbers, body 14px, table header 11.5px uppercase with 0.05em tracking.
- **Shape:** cards 12px radius with a subtle shadow; buttons and inputs 8px radius; badges as pills.
- The design-system CSS is the **last style block** before `</style>` ("PROFESSIONAL DESIGN SYSTEM — final layer"). Earlier style layers still exist underneath, so put new overrides in or after the final layer.

---

## 9. Work Completed (Chronological Summary)

1. Built the multi-role prototype: Super Admin, Campus Admin, Accountant, Teacher, Parent; feature toggles; billing lockout; Reset Demo.
2. Campus Admin features: Sibling Linking, Online Classes and auto-attendance, Master Test Schedule, Test Reports and Operational Reports, PTMs, Expenses (OpEx/CapEx), Complaints inbox, How To Use video guides with an add/edit drawer and player.
3. Accountant class-wise fees, overview feed; teacher overview; parent multi-child; teacher multi-class and multi-subject; exports and filters on every page; responsive layout and mobile nav.
4. **Stage 1:** Title Case everywhere. **Stage 2:** sample data trimmed to 3–5 records with consistent links.
5. Added the **campus model**, editable **subdomains**, Super Admin campus management, per-campus feature toggles, and the **CEO / Group Principal** role (All Campuses, Campus Selector, Staff Directory).
6. Portal address format changed to **`campusgrid.app/<school>`** (platform first). Technically this is a URL path, not a DNS subdomain; the form field is still labelled "Subdomain".
7. Campus Selector charts made compact and paired with tables.
8. **Super Admin redesign**, plus a new **professional design system** across all roles (details in sections 3 and 8).

**Quality checks used:** a Playwright crawler clicks every control on every page in every role, including drawer and modal buttons and form submits (latest run: 1,748 clicks, 0 errors, 0 "undefined/NaN" text). A responsive overflow audit at 360, 768, 1280 and 1920px is clean. Role-specific regression scripts cover the main flows.

---

## 10. Known Items And Next Steps

- **Next planned step:** analyse the **CEO / Group Principal** role page by page (P1/P2/P3), then Campus Admin, Accountant, Teacher and Parent the same way.
- Only DHA has full live data; other campuses use summary data, and newly added campuses show "No Records Yet".
- Guide engagement numbers on the Super Admin How To Use page are sample data.
- The **Starter** plan excludes Expenses, Online Classes and Test Reports. Al-Noor (Starter) therefore shows 8/14 modules.
- Google Fonts load from the web; offline previews fall back to system fonts.
- Two old test scripts (`edit_test`, `filters_test`) still target behaviour that was intentionally removed (the inline status switch and the Super Admin ticker). They need updating, not the app.
- The complaint "Send Reply" button has a `data-action` with no click handler on purpose; it submits its form.

---

## 11. Rules For Making Changes

1. Edit `ilmchain-claude-mockup.html` in place, keep all roles working, and keep Reset Demo restoring everything (put new state in `seed()` and new view state in `initUI()`).
2. Use the existing helpers and patterns (`P`, `A`, `CH`, `IN`, `SUB`, `openDrawer`, `openModal`, `toast` with Undo, `guard()` for every write).
3. Respect `feat()` / `cfeat()` / `PLAN_LOCK` for anything module-dependent.
4. Keep Title Case on labels and sentence case on descriptions; keep 3–5 sample records; use tabular numbers.
5. After changes: syntax-check the script, render every page for every role, check console errors, test 360px mobile, then deliver the single file.
