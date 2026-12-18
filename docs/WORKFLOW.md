# Workflow — how work is done on this project

Binding rules live in `CLAUDE.md`; this file explains the operating procedure and the reasons, so a fresh session (or agent) can continue
without the original conversation. Read `docs/ARCHITECTURE.md` for what the code is.

## 1. People and agents
- **User**: product owner. Decisions are final and are recorded with a date in `CLAUDE.md` / the role progress file.
- **Lead (main Claude session)**: coordinates, runs the production build, updates `CLAUDE.md`, `MEMORY.md`, memory notes, merges QA verdicts.
- **senior-developer** (`.claude/agents/senior-developer.md`): ports/fixes. Never signs off own work.
- **senior-qa** (`.claude/agents/senior-qa.md`): read-only on `web/src`, `supabase/`, `design-preview/`; writes only to a scratch dir and `web/scripts/design-qa/`.
  Sign-off needs command output as evidence.
- Both agents run as a **parallel pipeline**: dev ports page N while QA verifies page N−1; QA GAPs return to dev as the next item.
  Order per role: shell → Overview → remaining pages → overlays. Rounds used so far: R1 shell+overview+first pages, R2 remaining pages, R3 overlays, then GAP rounds until PASS.
- Agents only start on the user's go-ahead; the user may say "start next role automatically" (they did after Teacher).
- Do not spawn extra agents unless the user asks / the workflow above calls for dev+QA.

## 2. Handoff (so nothing depends on one session)
`docs/progress/<role>.md`: Scope, Rules, CSS note, Plan, Decisions, **Status log (newest first)**, Next action. Every checkpoint appends a dated line.
A new session reads it, then CLAUDE.md, the two agent files, the latest reference module doc, then relaunches dev/QA for the next round.
Status lines to watch: `READY FOR QA`, `VERDICT: PASS|FAIL`, `GAP-<id>`.

## 3. Port procedure for a role (proven on Exec, Admin, Accountant, Teacher, Parent)
1. Read `docs/progress/<role>.md`, diff the role's design `<style>` vs `super-admin-locked.html`, inventory design `NAV`, `BNAV`, quick actions, `GUIDE_VIEWS`
   (record in progress file). QA captures design refs + `inventory.cjs` (a click-through behaviour checklist: every `data-action`, handler, toast, animation).
2. Shell: add `ROLE_SHELL.<role>` hook (`<role>ShellConfig.tsx`), nav in `navigation.ts`, bnav ids, `design-<role>.css`, theme (add to generator `ROLES`),
   layout imports, role provider in the layout, add prefix to `PortalShell` `DESIGN_SHELL_PREFIXES` if new.
3. Pages: for each design page render it in the design (`ui.page.<role>='<id>'; render()`), read `#content.outerHTML`, match tags/classes/attrs/text/icons/order.
   Use the **final** `P['<id>']`. Reproduce post-processors (see ARCHITECTURE §6). Buttons stay `<button>`. App-only pages keep the design shell but may use legacy content.
4. Overlays: `DesignModal`/`DesignDrawer` portal to `document.body`; savebar on body. Form errors via `FormError`.
5. Toasts: text/tone/actions identical to the design handler (Undo/View actions via `toasts.ts`), count toasts through `pf()`.
6. Stores: extend the role store; keep dummy data as is; callbacks read latest state through refs.
7. Docs: `docs/modules/<role>.md` (every button → behaviour → file/store fn, toasts, known gaps, troubleshooting), progress file, `MEMORY.md` status,
   `CLAUDE.md` module block, QA README + cases, Claude memory notes. A module is not done until its doc is current (user rule).

## 4. Verification gates (all mandatory before "done"; see `docs/QA_PLAYBOOK.md`)
`strict.cjs` (pages) · `overlaydiff2.cjs` (drawers/modals) · `anim.cjs` · `smoke.cjs` (click-through + console errors) · `formcheck.cjs` (form errors) ·
`npm run typecheck` · `npm run lint:tokens` · `NODE_ENV=production npx next build` (lead runs it; **stop every dev server first**, the build overwrites `.next` and kills dev servers — QA lost runs to this).
Every non-zero diff line = DATA (allowed) or GAP (fix). Zero GAPs = done. Never write "match" without the diff output.
When a shared file changes (kit, ShellFrame, DesignDrawer, AccountantOverlays…), QA re-runs strict + overlays + smoke for **other roles** and compares against baselines
(`/tmp/ilmchain-qa/baseline-*`, `baseline-r5-*`, `baseline-p1-*`; `/tmp` can be wiped — regenerate).

## 5. Decision rules recorded from the user
- Exact copy, "close enough" is a failure; never re-interpret the design in Tailwind. (2026-12-10)
- App data is dummy: never change or reseed data in a port; QA reports structural GAPs only. (2026-12-11)
- All modals are right-side drawers in every role. (2026-12-11)
- No SMS wording: email + WhatsApp only.
- Shared shell for all roles; shell fixes apply to all roles at once. (2026-12-10)
- Executive keeps app-only "Complaints And Feedback" page; "New Announcement" removed from Overview/Campuses heads (kept on Announcements).
- Autonomous decisions: during ports decide open questions yourself, log in the progress file, don't stop to ask (user preference). Ask only for genuinely
  user-owned product decisions.
- Ilmchain palette applies to all roles + login; one palette file. (2026-12-11)
- Always answer the user in English; terse style in this repo's sessions is caveman/ultracave mode (hook) — docs and code comments stay in normal prose.
- No commits/pushes unless the user asks. Don't stop processes you didn't start. Scratch files go to the session scratchpad, not `/tmp`.
- QA/design bugs: when the design itself errors (e.g. undefined `downloadCSV`), the app must NOT copy the error; QA decides and logs the substitute.

## 6. Pitfalls found the hard way
- Design redefines pages in later script blocks → port the last definition.
- `titleFix` replaces `&`→`And` only inside `TC_SEL` elements; table headers (th) count. A missed one shows "Date & Time" vs "Date And Time" (GAP).
- Close/Cancel buttons need the `x` icon (`iconizeButtons`) — missing icon was GAP on Parent overlays.
- Drawer autofocus: design `openDrawer` focuses first field after 220 ms; `openModal` does not. Shared kit handles this; don't add per-page focus.
- Form errors need submit event + `noValidate`; see ARCHITECTURE §6.
- Store state captured in closures goes stale (toast Undo) — use refs.
- Session-only writes vanish on reload; QA steps that reload must create data in-page first (e.g. PTM create → row → edit).
- Admin `ad-edit-fee`: design's own Edit fee button can't be clicked (stopPropagation blocks delegated handler) → QA calls `A['edit-fee']` directly.
- Accountant/admin share the discount-rules localStorage key.
- Parent "Record payment" is deliberately not ported (cross-family data leak). Anyone touching parent vouchers must keep it that way unless the user decides.
- Production build and dev server fight over `.next`. Never run both at once.
- `design-preview` html files are huge; don't Read whole — grep/slice.
- Folder naming: repo dir is `/home/user-0067/Desktop/ilmchain` (renamed from `skolgrid` on 2026-12-18); older notes may still say `/home/user-0067/Desktop/skolgrid`. Agent files and QA README say "repo root" / use `git rev-parse --show-toplevel`. Scratch dirs named `/tmp/ilmchain-qa` or `/tmp/skolgrid-qa` may both exist.

## 7. Status board (2026-12-12)
All six roles ported and QA PASS with zero GAP: Super Admin, Executive Principal, School Admin, Accountant, Teacher (round 5c), Parent (round 5). Production build OK.
Backend wiring (Supabase auth/data, notifications, Mushir) is the next phase and not started in the UI.
