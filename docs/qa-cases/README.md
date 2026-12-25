# QA cases

Reusable, reviewable test cases. One file per role and module: `docs/qa-cases/<role>/<module>.md`
(roles: `superadmin`, `group`, `admin`, `accountant`, `teacher`, `parent`, plus `cross-role/` for flows that span roles).

## How they are used
- **Before every QA run** the QA agent reads the matching case file and runs each case first, then adds its own checks from
  `.claude/skills/_shared/qa-depth-checklist.md`.
- **After every run** the QA agent appends a case for each bug it found (tag `regression`) and for each new check that proved useful.
  It searches the file first and updates an existing case instead of adding a near-duplicate.
- **When a bug is fixed** QA re-runs the case and sets its status to `verified` with the date.
- The user may also write cases by hand in the same format ("test it this way").
- The QA agent may write only under `docs/qa-cases/`, never source code.

## Case format (copy `_TEMPLATE.md`)
Fixed fields so cases stay machine-readable and dedupable. IDs: `<ROLE>-<MODULE>-<NNN>`, never reused.

```
### ACC-CHALLANS-001 · Empty bulk challan form shows validation
- role: accountant            - page: /accountant/challans      - tags: form, validation, regression
- severity: major             - status: open | fixed | verified   - found: 2026-12-15   - verified: -
- preconditions: logged in as accounts.c1@beacons.edu, mock or supabase mode
- steps:
  1. Open Fees And Challans, click "Generate Bulk Challans".
  2. Click "Generate" without filling anything.
- expected: red form error shows, required fields marked invalid, drawer stays open, no write request.
- actual (when failing): drawer closed and a challan was created.
- evidence: path to screenshot / log / request
- automation: script + case name if one covers it (e.g. controls-sweep EMPTY-WRITE), else "manual"
```

## Rules
- A case describes one observable behaviour. Steps are exact enough for someone else to repeat them.
- Only add a case if it found a bug, covers a flow or risk not yet in the file, or the user asked for it. No filler.
- Delete a case when its feature is removed (owner rule, 2026-12-25); git keeps the history. Keep every case one line where possible. See "Test cases and docs rule" in `CLAUDE.md`.
- Data is dummy: cases must not depend on specific seed values except as stated in `preconditions`.

## Learning loop
`_lessons.md` is the agent's memory of misses and false alarms plus a per-run metrics table. `senior-qa` reads it first and appends to it last. `_tester-eye.md` (created after the first human-vs-agent comparison) describes what the owner notices when testing by hand.
