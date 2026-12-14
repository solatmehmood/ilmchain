# QA specs — UI baselines per role/page

`snapshot.cjs` also covers settings and app-only pages. Appearance is not covered here: run `layout-audit.cjs`.

Machine-readable "expected UI" captured from the live app by `web/scripts/qa-knowledge/snapshot.cjs`.
File: `docs/qa-specs/<role>/<page-id>.<desktop|mobile>.json` (desktop 1440x900, mobile 375x812).
Each element (every link, button, input, select, `[data-action]`, `[onclick]` in `#content #sidebar .topbar #bnav #ticker`) records:
region, tag, class list, visible label, icon presence, attrs (`data-*`, `href`, `type`, `name`, `placeholder`, `title`, `aria-label`, `disabled`) and computed style
(color, backgroundColor, fontSize, fontWeight, fontFamily, borderRadius, border width/color, paddingTop/Right, height, opacity, boxShadow).
Behaviour (button -> what happens, toast, drawer, route, store function) lives in `docs/modules/<role>.md`; API routes in `.claude/skills/_shared/app-knowledge.md` section 4.

## Commands (dev server on :3010 must be up; run from `web/`)
```bash
ROLE=teacher node scripts/qa-knowledge/snapshot.cjs                 # diff current UI vs baseline (FAIL lines = changes)
ROLE=all node scripts/qa-knowledge/snapshot.cjs                     # every role
ROLE=parent PAGES=p-fees node scripts/qa-knowledge/snapshot.cjs     # one page
ROLE=admin UPDATE=1 node scripts/qa-knowledge/snapshot.cjs          # re-baseline after an APPROVED UI change
```
Roles: superadmin, group, admin, accountant, teacher, parent. Page ids per role: `web/scripts/design-qa/roles.cjs`.
Diff kinds: `ADDED`, `REMOVED`, `CLASS`, `ICON`, `ACTION/ATTR`, `STYLE <prop> old -> new`. A diff is either an approved change (re-baseline + update the module doc in the same task) or a regression (report).
Baselines include dummy data labels (rows, counts, dates); label-only diffs on data rows are DATA, not bugs. Never re-baseline to make a failing check pass.
Prints `TELEMETRY` lines for `pageerror` and `console.error` (favicon 404 filtered by text only; a bare "404 (Not Found)" console line is the known favicon).
