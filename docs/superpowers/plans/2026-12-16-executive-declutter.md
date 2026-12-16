# Executive declutter implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans.

**Goal:** Implement the owner-approved declutter of the Executive pages.
**Architecture:** View-only changes in `web/src/components/executive/*` plus display strings in `web/src/components/admin/*`. Tabs are two new keys in the executive `ui` state: `gpFinView` (`fees` | `expenses`) and `gpOpsView` (`students` | `staff` | `issues`).
**Spec:** `docs/superpowers/specs/2026-12-16-executive-declutter-design.md`

## Global constraints
- Stored values `OpEx` / `CapEx`, API contracts and data unchanged; labels are "Running costs" and "One-time purchases".
- Kit components and CSS variables only. No commit, no deploy.

## Review focus
1. Open issues card after the user left filters set on the Issues tab: filters reset to open issues, all campuses.
2. Campus with no School Admin: Assign must still be reachable.
3. Expense type filter must not change Net surplus on the Fees tab.
4. Past month selected: campus collection table follows the month.
5. More than one page of expenses: every record reachable.

## Tasks
- [ ] 1. `executiveStore.tsx` ui keys; `ExecutiveOverview.tsx` card links.
- [ ] 2. `CampusSelectorView.tsx`: remove directory stat row.
- [ ] 3. `StaffDirectoryView.tsx`: remove strip; Replace in row; Assign in block head.
- [ ] 4. `FinanceSummaryView.tsx`: tabs, one Add Expense, no defaulters sample, pagination, month-aware table.
- [ ] 5. `OperationsAttendanceView.tsx`: three tabs.
- [ ] 6. Plain wording in Executive and School Admin display strings.
- [ ] 7. Verify: typecheck, lint:tokens, production build in an isolated copy, Playwright walk of every changed page at 1440 and 375 with screenshots opened and each review-focus item asserted.
- [ ] 8. Update QA cases (`smoke-group.cjs`, `overlaydiff2.cjs`, `formcheck.cjs`), module docs, `KNOWN_ISSUES.md`, `CLAUDE.md`.
