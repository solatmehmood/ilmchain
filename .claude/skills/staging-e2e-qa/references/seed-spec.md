# Seed spec (phase 1): two realistic schools, from scratch, on the real staging DB

> Where this file differs, `CLAUDE.md` wins: no subscription plans or size limits, grace or read-only mode (rules 15, 16); no forced password change; no SMS; one Export button, CSV only; school/person columns left-aligned (rule 6).

Staging starts empty except the Super Admin profile (verified 2026-12-21: 0 schools). Never delete what exists; add. Names carry `QA-STG` only in the *internal* tag (e-mails `+stg-…`, `manifest.json`); display names look real so UI length, wrapping and sorting are realistic. If the owner wants the schools to stay as demo data, say so in the report.

## Schools
| | School A "Al-Hira Grammar School" | School B "Roshan Education Network" |
|---|---|---|
| Slug / city | `alhira` / Faisalabad | `roshan` / Lahore |
| Campuses | 1 ("Main Campus") | 3 ("Gulberg", "DHA Phase 5", "Johar Town") |
| Plan / roles enabled | **Growth** (limit 800 students, 2 campuses; real plans in `plan_configs`: Starter 14,000 PKR/300 students/1 campus, Growth 28,000/800/2, Enterprise 48,000/unlimited), owner+admin+teacher+accountant+parent | **Enterprise** (3 campuses need it), all roles, all features (campuses, attendance, fees, expenses, ptm, timetable, syllabus, online, diary, tests, exams, siblings, complaints) |
| Students (target) | ~320 (Nursery–Class 8, 1–2 sections) | ~1,150 total: Gulberg 480, DHA 420, Johar 250 |
| Staff | owner 1, admin 1, accountant 1, teachers ~14 | owner 1, admins 3 (1/campus), accountants 3, teachers ~45 |
| Parents with logins | 12 (3 with siblings) | 30 (8 with siblings across sections; 2 across campuses) |
One school is also used for a **plan/feature-disabled** variant (turn a feature off, verify guard) and one for **billing states** (Trial → Active → Locked → resume).

## Realistic figures (PKR)
- Tuition by grade (monthly): Nursery–KG 4,500–6,000; Class 1–5 6,500–9,500; Class 6–8 10,000–14,000; campus premium +0–3,000 (DHA). Activity 500–1,500, computer 400–800 from Class 3. Late fine 500 after due date (rule in `discount_rules.late_fine_pkr`). Whole rupees only; no decimals.
- Discounts: sibling 2nd child 10 %, 3rd+ 15 %, teacher child 50 %, merit 10–25 %, reference up to 20 %, custom with reason. Include fixed-amount and percent concessions in `students.concession_*`.
- Salaries: teachers 35,000–95,000; admin 60,000–110,000; accountant 55,000–80,000; allowances 0–8,000; bonus 0–20,000; working days 26; absent-day deductions per rule.
- Expenses: categories (utilities, repairs, stationery, events, transport, salaries) 2,000–450,000; assets with per-unit vs total amount cases; mix of running costs vs one-time purchases.
- Names: Pakistani given/family names (Urdu transliterations), father/guardian names, +92 3xx-xxxxxxx phones, CNIC-style ids only if the app asks, admission numbers `<SCH>-<year>-<seq>`. Include edge names: very long (60+ chars), apostrophes (O'Neil), Urdu script, double spaces, leading/trailing spaces, two students with the same name in one class, siblings with different surnames.
- Dates: session 2026-27 (April–March), "today" in PKT. Back-date admissions to April, generate challans for every month Apr → current month (so Executive month filters and earlier-month reports have data), attendance for ≥ 2 full months (≥ 1,000 rows per month per school), exam marks: First Term + Mid Term × 5–6 subjects × all students (≥ 4,000 rows), 30+ tests, 20+ online classes, diary entries, notices, complaints, PTM requests, expenses, payroll slips for at least 2 months.

## How each thing is created (path matters)
| Thing | Real path (must be exercised at least once, with screenshots/ids) | Volume path (allowed after that) |
|---|---|---|
| School + owner + admin logins | Super Admin UI **Add School** (all fields; one with a bad e-mail, one duplicate name/slug rejected) | — |
| Campuses | Super Admin → school → campuses; owner/admin views reflect | service insert only if UI is bulk-hostile |
| Temp passwords & first sign-in | each role's first login forces password change; old fails, new works, landing page correct | — |
| Staff (admin, accountant, teacher) | Owner/Admin **Add Staff** drawer; Teacher assigned to class; salary set | service insert for the remaining teachers (create via admin API so auth users exist) |
| Classes/sections, subjects, fee structure, discount rules | Admin setup pages | service insert |
| Students / families | Admin **Add Student** (all fields), **CSV import** (valid file, file with bad rows, duplicate admission no, 1,000+ rows), sibling link, edit, transfer, leave | service insert for the bulk |
| Challans / payments | Accountant generate challans (month/campus/class), record cash/bank/online payments incl. partial, over-payment rejected, duplicate click, decimal rejected | `launch-pay.cjs` pattern through the real API with logged-in sessions (not raw inserts) so rules/triggers run |
| Attendance | Teacher marks class register (own class only); admin staff attendance | API loop |
| Exam marks, tests, diary, online classes | Teacher pages | API loop |
| Notices, complaints, PTM | Owner/Admin/Parent respectively | API loop |
| Expenses, assets, payroll | Admin/Accountant pages; payroll draft → approve (owner) → disburse | API loop |
Parents: one login per family created through the admin family flow; at least one parent with 2 children in different classes, one with children in 2 campuses.

## Manifest (`docs/qa-staging-<date>/run/manifest.json`; ids, roles, e-mails and counts only, never passwords or keys)
Record: school ids/slugs, campus ids, every created user (role, e-mail, id), class ids, student count per class/campus, fee structure, challan count per month, payment count and sum, attendance rows per month, marks rows, expected totals (computed independently while seeding: billed, collected, outstanding per campus per month; payroll net sum). Phase 4 compares screens to this **and** to SQL; the security phase ends by re-counting rows to prove nothing was lost.

## Volume and timing
Size to just over the 1000-row cap, not to the maximum: School A (~320 students) already gives ~7,000 attendance rows per month and ~3,200 mark rows; School B can be trimmed to ~700 students if time is short (keep 3 campuses with unequal sizes). API-driven creation costs ~0.5–1 s per call: use a pool of 8 and keep the real-path part to representative slices (one class, one month, N payments); fill the rest with service-role inserts and say which rows are which.

## Seed sanity gate (before phase 2)
Counts in DB = counts in manifest; every role can sign in; no school sees another's rows; seed volume > 1000 rows for attendance-per-month and marks; API timings re-measured at volume (record median/p95 per slow route).

## Plan-limit rows (use the real plans)
A throwaway school on **Starter** (limit 300 students, 1 campus) is filled to exactly 300 and the 301st admit (UI, CSV import, parallel adds) must be refused with a clear message (`enforce_student_cap`); a second campus on Starter/Growth beyond `campus_limit` must be refused; School A (~320 students) must NOT fit on Starter, which proves the cap on realistic data.
