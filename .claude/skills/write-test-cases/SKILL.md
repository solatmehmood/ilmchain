---
name: write-test-cases
description: Use whenever test cases are written, updated or run in Ilmchain: a new feature, a changed screen, a reproduced bug, or a request to cover a role or module.
---

# Writing Ilmchain test cases

One file per role: `docs/qa-cases/<role>/test-cases.md`. Every role uses this same format.

`| ID | Tag | Case | Expected | Result |`

- One line per case, one observable behaviour. No duplicates, no stale text.
- ID: `<ROLE>-<AREA>-<NN>`, never reused. Tag: Smoke, Regression or Security.
- Result: `Pass YYYY-MM-DD`, `Fail YYYY-MM-DD`, or `Not run`. Write it only after running that case.
- Expected comes from the owner's rule (`CLAUDE.md`, module doc), not from what the app does now. Unclear: ask.

## When
| Event | Do |
|---|---|
| New feature | Add cases for it and for every screen or role it touches |
| Changed behaviour | Edit its cases; set them to `Not run` |
| Removed behaviour | Delete its cases |
| Bug reproduced | Add or update a case that fails now, then fix, rerun, record Pass. Add cases for linked screens |
| Shared code or style changed | Set cases of every affected role to `Not run` |

## Coverage checklist (every page, every role)
List the page's controls first, then map each line below to a case. Skip a line only if the page lacks it.
1. **Flow:** create, view, edit, delete, cancel; saved data survives a reload.
2. **Data:** every figure, total, badge and list matches the database; empty, one, many, long text.
3. **Filters:** each tab, dropdown, search, month, Reset; counts and Export follow them.
4. **Links:** every card, row, link, bell item and menu entry opens the right place; external links open a new tab.
5. **Drawers:** each one opens with rows present; content, validation errors, buttons, close; same layout as other drawers.
6. **Buttons:** every button does something; no double submit; success shown only after the server saved.
7. **Layout:** 375, 768, 1100, 1440 wide: no sideways scroll, alignment, clipped text. Look at the screenshots.
8. **Cross-role:** what another role sees after the action.
9. **Security:** other role, other family, other class, other campus, other school, signed out, feature switched off; API as well as screen.
10. **Errors:** no console errors or failed requests.

## Running
- Local database and `qa-` schools only. Never Apex data, `.env.local` or a remote project.
- Email must be off: use a server with no email keys (`web/scripts/qa-knowledge/ad-cases/rebuild.sh`, port 3012, in a copy holding no `.env*` file except `.env.localdb.local`).
- A runner creates what it needs and deletes only that, in `finally`.
- A page check with no rows does not prove rows or drawers: seed one.
- Give long runs 15 minutes. A timeout is not a product failure.
- Sort each failure: app bug, outdated test, or environment. Report older app bugs to the owner before fixing.

## Report
Per role: total, pass, fail, not run, bugs found. Never claim coverage for a case not run.
