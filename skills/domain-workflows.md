# Domain Workflows (`skills/domain-workflows.md`)

> Where this file differs, `CLAUDE.md` wins: no subscription plans or size limits, grace or read-only mode (rules 15, 16); no forced password change; no SMS; one Export button, CSV only; school/person columns left-aligned (rule 6).

> **Status:** Blueprint ready to be finalized from approved `design-preview/` UI screens.

---

## 1. Routes, Slugs, Unique Email Routing & Post-Logout Routing
- `ilmchain.com/login` → `Super Admin` → Super Admin Overview Dashboard (Logout returns to `ilmchain.com/login`).
- `ilmchain.com/[schoolSlug]/login` → Clean branded school login (no campus dropdown or color picker on login). **Duplicate emails are strictly blocked across registration** so each email uniquely resolves to its assigned `school_id`, `campus_id`, and `role`, routing directly to that user's campus & role dashboard (Logout returns to `ilmchain.com/[schoolSlug]/login`).
- `ilmchain.com/[schoolSlug]/[campusSlug]/login` → Optional direct campus-branded route scoped strictly to `campus_id` (Logout returns to `ilmchain.com/[schoolSlug]/[campusSlug]/login`).

### Universal Profile Self-Update & Logout (All 6 Roles)
- **Open Profile:** Accessible from topbar `My Profile` button or signed-in user dropdown.
- **Self-Update:** Edit full name, phone/contact, and avatar/photo. Server/UI strictly ignores or rejects any attempt to modify `role`, `school_id`, or `campus_id`.
- **Logout:** Triggered from the **Logout** button inside the Profile panel; clears active session and redirects to the user's matching branded login route.

---

## 2. Role Navigation & Button-by-Button Actions

### Super Admin (🔒 LOCKED — Complete 14-Page & Sub-View Map)
1. **Super Admin Login (`ilmchain.com/login`):** Centered `420px` card over `assets/login-bg.jpg`, Email/Password + inline `Show`/`Hide` toggle, `Keep me signed in`, `Sign In` routes directly to `sa-overview`.
2. **Global Topbar, Sidebar Shell & Billing Bell (`#bell-menu`):** Left sidebar toggle + `Ilmchain` brand; right Billing Bell (4-item scrollable dropdown with individual `Read` + `Mark All Read`), Date, Profile pill (`#profile-menu`); 8-item navy sidebar (`Overview`, `Revenue & Growth`, `Schools & Billing`, `Plans & Pricing`, `Feature Toggles`, `Billing & Lockout Rules`, `Deleted Schools`, `How to Use`).
3. **Platform Overview (`sa-overview`):** Navy/Gold 1-Week Expiry Alert marquee (pauses on hover), 4 clickable PKR/school/campus/student KPI cards, `Billing & Revenue Progress` chart + `Subscription Plans Breakdown`, `Subscriptions Ending Within 7 Days` table with Plan filter and `Renew / Bill`.
4. **Revenue & Growth (`sa-revenue`):** 4 PKR KPI cards, Time/Plan/Status filters + Reset, 6-month High/Low line graph (`High`/`Low` pills), Month-by-Month `Gaining`/`Losing` report, 5-row Revenue Ledger, working `Export Report (CSV)`.
5. **Schools & Billing (`sa-schools`):** Search (`/`), Status pills, Plan filter (`Starter`/`Growth`/`Enterprise`), Campus Type filter (`Single`/`Multi-Campus`), Reset, 7-column schools directory with plan badges, PKR rates, and student usage bars.
6. **Add School Drawer (`#school-form`) + Edit School Drawer:** School Name, `[schoolSlug]` live availability check, City, Country, `Principal Email` (auto-emails login credentials), Plan select (auto-fills & clamps `Students (approx.)` to plan cap), Payment Method, `Initial billing status` (`15-Day Free Trial`, `Active`, `Grace Period`), Single/Multi-Campus (`[campusSlug]` 1–30), **`Enabled Roles For This School`** (`School Admin` & `Teacher` required; `Executive Principal`, `Accountant`, and `Parent / Student` toggleable ON/OFF — toggling `Accountant` OFF automatically unlocks Class Fee Setup & fee controls for School Admin; selecting Multi-Campus auto-enables `Executive Principal`), and Enable-all modules checkbox.
7. **School Detail Drawer & Modals (`openSchool`, Status Change, Delete School):** View/edit school profile, manage campuses (`Campus 1, 2, 3`), record/view invoices, confirm status changes (`Active`/`Grace Period`/`Read-Only Lockout`), and type-to-confirm soft Delete School (30-day retention).
8. **Plans & Pricing (`sa-plans`):** 3 selectable Plan cards (`Starter`, `Growth`, `Enterprise`), edit Monthly Price (PKR), Student Limit (or Unlimited), Tagline, and toggle Included/Excluded across all 14 modules with Search & status filter.
9. **Feature Toggles (`sa-features`):** 2-column layout (Schools list + Plan-tiered `Starter` → `Growth` → `Enterprise` module tiles), Whole School vs. Per-Campus scope bar, Module Search, Plan Tier & `ON/OFF` filters, `Enable All` / `Disable All`.
10. **Billing & Lockout Rules (`sa-billing`) + Grace Exception Modal:** 3-step First-Payment Anniversary lifecycle, Grace window pills/custom input, Auto-Lock switch, Post-Grace Lockout mode (`Blur Mode Lockout` vs. `Force Sign-Out & Block`), Parent View-Only switch, Sender/Reply-To emails + 4 auto-send triggers (`2 days before due`, `On due date`, `Daily in grace`, `On Lockout`) + 4 editable email templates, Per-School Grace Exceptions modal.
11. **Deleted Schools (`sa-deleted`):** Plain-English 30-day recycle bin (`Deleted schools`, `Deleting forever soon`, `Monthly value (PKR)`), Plan filter + Search, `Time Left To Restore` bar, Backup download, `Restore`, and `Delete Forever`.
12. **How to Use (`sa-guides`) + Add/Edit Video Guide Drawer + Player Modal:** Role tabs (`Super Admin`, `Executive Principal`, `School Admin`, `Accountant`, `Teacher`, `Parent / Student`) with live counts, `+ Add Video Guide` supporting YouTube/Vimeo URL or **Upload Video From Computer** (`MP4`/`WebM`/`MOV`), HTML5 `<video controls>` player, zero watched badges or progress bars.
13. **Account Settings (`account-settings`):** Personal Profile card — Upload/Remove Picture, Full Name, Phone Number, Email Address, `Cancel` / `Save Changes`.
14. **Profile Dropdown (`#profile-menu`):** User name/email header, `Account Settings` navigation, and `Logout` button returning cleanly to `ilmchain.com/login`.

### Executive Principal (🔒 LOCKED — Complete 8-Surface Map, `design-preview/executive-principal-locked.html`)
- **Branded School Login Sync:** Configures the school's uploaded logo (or crest fallback) and portal header/`Sign In` accent color (4 presets + custom picker) inside **Account Settings / Profile**, syncing automatically to `ilmchain.com/[schoolSlug]/login` while keeping the Ilmchain backdrop and locked typography intact. Unique email enforcement auto-routes every user straight to their assigned campus and role dashboard (no campus dropdown on login).
- **Executive Overview (`gp-overview`):** Academic **Session Switcher** (`2026–27` default, `2025–26`, `2027–28`), **`+ New Announcement`** CTA, 8 symmetrical clickable KPI cards (Total Campuses, Total Students, Total Staff, Attendance Today, Dec Fee Revenue, Dec Expenses, Dec Net Surplus, Open Issues), 3 Ilmchain charts, **Campus Performance Ranking** (`Top` vs `Lagging` composite score), and school org chart starting at Executive Principal (no Super Admin node).
- **Campus Selector (`gp-campus`):** 3-level drill-down — **Level 1** (`All Campuses Directory` with 4 KPI cards + optimized list scaling to 20+ campuses) → **Level 2** (`Campus Overview` with **`Edit Campus Info`** modal using Campus Head staff dropdown, **`+ Add Staff`**, **`Manage Staff`**, 6 clickable KPI cards, and 2 campus-specific charts) → **Level 3** (Dedicated Campus Sub-Pages for `Students & Classes`, `Campus Staff` CRUD with inline Role dropdown, `Fee Revenue` with Month filter, `Expenses OpEx/CapEx` with `+ Add Expense`, `Attendance, Diary & Online Classes`, and `Results, Tests, PTMs & Complaints`).
- **Fees & Expenses (`gp-finance`):** Specific **Month Filter (`<input type="month">`)**, Campus & OpEx/CapEx filters, **`+ Add Expense`** modal (Campus, OpEx/CapEx, Category, Amount PKR, Date, Description), revenue vs. expense charts, campus collection summary, and **Fee Defaulters & Parent SMS Reminders** (`Voucher Created`, `Defaulter Reminder Sent`, `Payment Received`).
- **Attendance & Issues (`gp-ops`) + Issue Details Drawer:** 4-tab Issues Center (`All Issues`, `Students / Parents`, `Staff / Teachers`, `To Executive`) with Search, Campus & Status filters. Clicking any issue opens the **Issue Details Drawer** showing **Reported By** (name), **Role**, exact **Category** selected when creating the issue (`Complaint`, `Suggestion`, or `Feedback`), **Campus**, clean **Issue Detail** only, **Update Issue Status** (`Open` / `In Review` / `Resolved`), **Executive Principal Response**, and email notify toggle.
- **Announcements (`gp-notices`):** Dedicated sidebar page (plus `+ New Announcement` shortcuts in Overview & Campuses Directory) broadcasting to **All Campuses** or a selected campus with automatic **Email Notification**.
- **Staff Directory (`gp-staff`), How to Use (`gp-guides`), Account Settings & Logout:** Cross-campus staff overview, role-targeted walkthrough videos, Account Settings (personal info + School Logo & Portal Accent Color), and **Logout** returning directly to `ilmchain.com/[schoolSlug]/login`.

### School Admin
- **Students & Sibling Links:** Add/edit student, link siblings under shared parent/family ID.
- **Classes & Sections:** Manage grade levels, sections, room assignments, seat capacity, and class teachers; displays each class's **Monthly Fee (PKR)** read-only (`Set by Accountant`) when an active Accountant is assigned, and **automatically unlocks `Edit Fee`** for School Admin whenever a campus has **no active Accountant**.
- **Staff:** Manage teaching and non-teaching staff records; **self-role immutability** and **last-active-admin protection** strictly prevent a School Admin from changing their own role/status or removing the sole active School Admin account.
- **Online Classes (View-Only Monitoring):** Monitors live, upcoming, and past Zoom/Meet classes hosted by Teachers along with auto-recorded attendance logs (cannot schedule or cancel classes — scheduling/hosting belongs strictly to Teachers).
- **School/Campus Profile:** Update logo, campus details, active session (`2026–27`), and portal accent color.

### Accountant
- **Class Fee Setup & Vouchers (Exclusive Owner):** Owns all class fee structures (`Tuition`, `Activity`, `Computer` in PKR), discounts, late-fee fines, bulk challan generation, payment recording, receipts, and defaulters.
- **Defaulters & Parent Fee Reminders:** Filter overdue accounts; trigger parent reminders via Email/WhatsApp (`Voucher Created`, `Due / Defaulter Reminder`, `Payment Received`).
- **Staff Payroll (`/accountant/payroll`):** Manage per-staff Salary Structures (base salary, allowances, default deductions, working days/month, bank account/IBAN) for all campus staff (Teachers, School Admin, Accountant, Support), generate monthly payroll runs with automatic absent-day deductions pulled from Staff Attendance (with manual override, bonuses, Draft/Approved status), disburse single or bulk approved payslips (`Bank Transfer`, `Cash`, `Cheque`), export CSV/PDF, and print formatted payslips.
- **Expenses (`OpEx` vs. `CapEx`):** Log operational vs. capital expenses with category and campus scope.

### Teacher
- **Assigned Classes & Attendance:** Mark daily attendance; sync/import Zoom or Google Meet auto-attendance logs.
- **Daily Diary & Notices:** Post homework, classwork, and parent notices.
- **Test Schedules & Reports:** Schedule assessments and publish student marks/reports.

### Parent / Student
- **Linked Siblings:** Switch between linked children in the same school/campus.
- **Academic & Fee View:** View fee status/vouchers, attendance, daily diary, test reports, and PTM schedules.
- **Complaints & Feedback:** Submit and track complaints/feedback tickets.

---

## 3. Guards & Invariants
- **Campus Isolation:** Every query and mutation validates `school_id` + `campus_id`.
- **Billing-State Guard:** `Read-Only Lockout` blocks all mutations (`POST/PUT/PATCH/DELETE`, SMS triggers).
- **Feature-Toggle Guard:** Disabled modules (`OFF`) are blocked at both UI and server layers.
