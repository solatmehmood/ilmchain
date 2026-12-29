# Visual and truth checks (mandatory for every QA run and before any "fixed" claim)

> Where this file differs, `CLAUDE.md` wins: no forced password change; one button named Export, CSV only; no subscription plans or read-only mode; page URL `/owner` replaces `/executive` (API, component and style names keep `executive`); Super Admin has no plans page or `plans`/`billing-rules` API.

Loaded by `role-module-qa` and `full-app-e2e-qa`. Every item exists because a real defect got through without it.
A check that was not run is reported as **NOT RUN**, never as passed.

## 1. Layout audit (script, all roles in scope)
```bash
cd web && ROLE=<role|all> SHOTS=<scratch>/shots node scripts/qa-knowledge/layout-audit.cjs
```
Widths 375, 768, 1280, 1366, 1440, 1920. `ROLE=all` takes well over 10 minutes: run it in the background or one role at a time; no `SUMMARY` line means an incomplete run.
Paste the `SUMMARY` line and every `FINDING` into the report.
A finding is fixed, or listed with the reason it is acceptable. `INFO` lines (sideways scroll below 1024px) are judged by eye.
It covers clipped tables/row actions, clipped button labels, zigzag name columns, icons over input text, badges touching values,
off-centre tile icons, badges crowding the line below, crowded or out-of-plot chart labels, filter/caption mismatch, console errors.

## 2. Look at the screens (the script does not replace this)
- Open each frame with the Read tool. Use viewport-sized frames; a full-page image of a long page is unreadable,
  and draws the fixed bottom nav across the middle (not a bug).
- Also capture drawers, modals, menus, tabs, empty and error states; the script only loads pages.
- Look for crowding, misalignment, clipping, uneven spacing, low contrast, labels that disagree with data, uneven `.page-actions` / footer button heights, and redundant export buttons (use explicit `Export CSV` / `Export PDF` labels).
- A flaw copied from `design-preview/*-locked.html` is still a finding: mark it DESIGN and ask before changing it.
- `web/issues/`: open every image; each marked area is a required check, named in the report with PASS/FAIL.
  If the audit cannot detect a marked defect, add a check for it to `layout-audit.cjs`.

`web/issues/` screenshots (2026-12-12) and the check that flags each marked box (confirmed on the pre-fix commit `f42889e`):

| Image | Marked defect | Check | Width |
|---|---|---|---|
| 23-10, 23-13 | chart value label past the plot; `Avg` tag on its line | `CHART-OUTSIDE`, `CHART-TAG-ON-LINE` | all |
| 23-13 | filter "4 Mo" vs "6-month" caption; Peak High / Low pills crowding text | `LABEL-DATA`, `CROWDED-BELOW` | all |
| 23-14, 23-16 | school column zigzag | `ZIGZAG-COLUMN` | 1920 (Deleted shows it only there) |
| 23-14, 23-16 | plan badge touching price | `TOUCHING` | all |
| 23-15 | feature tile icons off centre | `ICON-OFFCENTRE` | all |

Include the width the reporter used; a new screenshot gets a new row.

## 3. Truth of every success message (Supabase mode)
For every action that shows a success toast or closes a form, fill one row. No evidence = FAIL.

| Action | Toast text | API status | Stored row/object/log read back | Still there after reload |
|---|---|---|---|---|

Applies to: save/edit (every field changed, not one), password change (old fails, new signs in, then restore),
send/remind (`notification_logs` row), upload (file opens in a second browser), delete (related auth users and settings gone).

## 4. New-tenant and first-sign-in journey (required when auth, schools or shared shell are in scope)
Create a probe school, sign in as its principal, see the forced password page with no error toast, change the password,
land on home, get 200 from that role's API. Then run the audit as that tenant with `FORBID="<other school names>"`,
and `PROBE=1` (flags any ticker content; names alone miss leaked demo events). Check by hand that notices and other lists are empty or match that tenant's DB rows. Purge the probe.

## 5. Both paths of every branch
A test that only reached one outcome (for example "no guardian email") does not verify the others. Name the paths not run.

## 6. After a fix
- All evidence must be newer than the last code edit. Any later edit re-runs the checks it can affect.
- Read what the diff **removed**: `git diff -U0 -- web/src | grep -E '^-.*(id="|<h3|className="card|<button|<label)'`.
  Every removed section is intended and named, or it is a bug. Never cut a block between two text markers without reading the diff.
- Run `smoke.cjs` for each touched role. Snapshot baselines do not cover every route (settings, app-only pages).
- Old baselines that differ because data moved: run the same snapshot on a pre-change copy and diff the two logs
  (normalise numbers). Only differences between the two runs belong to the change.
- CSS fixes are re-measured at all six widths; a rule scoped by a loose selector (`> *`) is checked on every table it matches.

## 7. Report must contain
Screens opened (by width) · `web/issues/` cases · audit SUMMARY and findings · toast truth table · paths NOT RUN ·
test data created and removed · time of last code edit versus evidence.
Never write "no layout issues" from diffs alone; write "no differences from baseline; visuals not reviewed".

## Screenshot rubric (a screenshot that is taken but not judged is not evidence)
For EVERY screenshot of a page, drawer or card, answer each line in the report (one word each, with the element named when not OK):
1. Alignment: do stacked/sibling cards share the same width and left edge? Is any action button far from the content it acts on?
2. Legibility: is every text readable against its background (contrast >= 4.5:1, 3:1 large)? Faded/blurred/low-opacity text in any state?
3. Duplicates: same control or label twice in view?
4. Completeness: empty or zero values where data should show; placeholders vs prefilled values; fields that look editable but are not (or the reverse).
5. Consistency: same entity, same control type across Add and Edit and across pages.
6. Polish: anything that looks unfinished or "not elegant" to a product owner.
Compute contrast and sibling-card geometry with a script, then look at the image as well.
