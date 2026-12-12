# Known issues, traps and open decisions (2026-12-12)

Check here before debugging. Items are classified: **APP** (real, open), **DATA** (dummy-data limitation), **HARNESS** (QA tooling), **DOC** (stale text), **DECISION** (waiting on the user).

## Product / backend
- **APP** Frontend still uses mock auth/data (`authService.ts`, `*Store.tsx`); backend APIs (`src/app/api/*`) and Supabase migrations exist but the UI is not wired → not deploy-ready.
- **APP** Many role writes are session-only (lost on reload): admin/teacher PTMs, expenses etc. Persistence only for the localStorage keys listed in ARCHITECTURE §5.
- **APP** `favicon.ico` missing in `web/` → console 404 on every page (the only expected console error).
- **APP** CSV exports are zipped (`downloadCSV` compression policy, user decision); design downloads plain CSV.
- **APP** Legacy Tailwind `AppShell`, legacy `components/parent/Parent{Attendance,Exams,Feedback}View.tsx`, `ChildSwitcher.tsx` still in the tree (unused by ported routes). Safe cleanup candidates only after the user agrees.
- **APP** Admin session term options are hardcoded "Term 1/2/3" (`AdminOverlays.tsx` ~1029); the design shows seed terms "First Term/Mid-Term/Final Term" (classified DATA).
- **APP** `NoticesPtmView.tsx` contains the word SMS in a code comment only (UI is clean).
- **APP** Toast close button in the design toast DOM lacks the design's `data-action` (QA treated as no GAP).
- **DECISION** App `students` module shows "Students & Admissions" where the design shows "Parent Portal" (awaiting user).
- **DECISION** Parent voucher "Record payment" intentionally not ported (design opens the accountant pay form listing every school challan = cross-family leak + writes accountant data). QA accepted as app-only exception; a family-scoped version would need a user decision.

## Data-dependent behaviours that QA cannot exercise (app data lacks them)
Notice diary drawer (no Notice rows), Live and Ended online-class drawers (no live/ended class at the demo time), PTM upcoming/past drawers + row click + Join + stopPropagation
(parent has 0 PTMs; teacher/admin have 0 until one is created in-page), teacher completed-test Highest/Lowest/Passed shown "—" (no per-student scores), some `ac-*` receipt/voucher
baselines. Treat as **DATA**, but a human should eyeball them once.

## Harness (see QA_PLAYBOOK §5)
SA smoke "cmdk quick search" after the 375px step; "Account Settings" / "logout" waitForURL timeouts on first compile; parallel QA runs time out; `GROUPS=` not always honoured;
`/tmp/skolgrid-qa` baselines get wiped (regenerate with `strict.cjs` per role: `baseline-r5-*`, `baseline-p1-*`); `invalid.cjs`/`fe.cjs` scratch scripts were lost and replaced by `formcheck.cjs`.
Production build kills any dev server on the same `.next`.

## Docs / naming
- **DOC** Brand is Ilmchain; many older notes (`SKOLGRID_BIBLE.md`, `MEMORY.md`, `skills/*.md`, SQL comments, `sg-*` ids) say SkolGrid. Same product.
- **DOC** `MEMORY.md` (repo root) is an older running log with SkolGrid-era phase text ("no backend yet"); the true current status is in `CLAUDE.md` + `docs/WORKFLOW.md §7`.
- **DOC** Some old notes use the path `/home/user-0067/Desktop/ilmchain`; the folder on disk is `/home/user-0067/Desktop/skolgrid`.
- **DOC** `docs/modules/executive-principal.md` still says Account Settings "not ported yet" in one table row (ported later; `ExecutiveAccountView.tsx` exists). Trust the code.
- **DOC** `skills/qa-and-regression.md` holds old BUG-xxx matrices (SA-LOG-xx, EP-MOD-xx …) from the pre-port locked HTML designs — historical reference, not the current verification method.

## Traps when changing code
- Never edit `design.css` or `design-preview/*-locked.html`. Never hand-edit `theme-ilmchain*.css`.
- Never change dummy data to "fix" a diff.
- `sg-*` DOM ids and `data-*` hooks are relied on by QA scripts and design CSS.
- Shared file edits ripple to all roles (see QA_PLAYBOOK §8).
- Accountant and admin share localStorage `ilmchain_ad_discount_rules_v1` (mock mode only; Supabase mode uses the DB).
- `DEMO_TODAY` (2026-12-08) drives all date logic; a challan with `dueDate < 2026-12-08` is Overdue.
