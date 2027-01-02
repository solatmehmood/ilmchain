# Super Admin Support Login Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Super Admin opens any school role's portal in a new tab as a chosen person, and can change password, remove, restore or delete any school user.

**Architecture:** A second address for the same app holds its own login. The Super Admin app issues a single-use ticket; the second address exchanges it for a real Supabase session of the target. A `support_sessions` row records entry and limits it to 1 hour.

**Tech Stack:** Next.js 15 App Router, `@supabase/ssr` 0.12, `@supabase/supabase-js` 2.x, Postgres migrations.

**Spec:** `docs/superpowers/specs/2027-01-02-super-admin-support-login-design.md`

## Global Constraints
- Branch `feat/support-login` (from `origin/dev`). No deploys. No new dependencies. Database mode only; mock mode hides the Roles tab.
- `NEXT_PUBLIC_SUPPORT_URL` = second address; local `http://127.0.0.1:3011` beside `http://localhost:3011`. Unset: User buttons disabled with a hint.
- Ticket: 32 random bytes, stored as SHA-256 hex, valid 60 s, single use. Session: 1 hour.
- Existing sign-ins of the target are never ended (entry, Exit, password change). Only Remove and Delete stop access.
- Super Admin accounts can never be targets. Every action is recorded.
- UI: drawers stay right-side, confirmations use `ConfirmPopup`, pills tabs, `SearchSelect`-style search, no raw hex in `src/components`.
- Service-role key and login tokens never reach the browser or logs.

## Review Focus
- Super Admin uses `127.0.0.1` themselves: button refuses with a message, their session is not overwritten.
- Second support login while an old support tab is open: tab is reused, old user's cached screen is replaced.
- Target removed or school locked between ticket and use: refused at consumption.
- Delete of a staff member with payroll or attendance records: refused, nothing changed.
- Browser blocks the popup: toast says so, no ticket left usable after 60 s.

Test runner for all tasks: `web/scripts/qa-knowledge/support-login.cjs` (plain Node `fetch` with one cookie jar per host; local only via `_guard.cjs`; creates its own throwaway users and deletes them). Run: `cd web && QA_ALLOW_SUPABASE=1 node scripts/qa-knowledge/support-login.cjs` with `npm run dev:local` up. Expected: `0 FAIL`.

---

### Task 1: Table and expiry

**Files:** Create `supabase/migrations/202612480001_support_sessions.sql`; modify `docs/OPEN_ITEMS_LOG.md` (apply before code), `web/package.json` (`dev:local` adds `NEXT_PUBLIC_SUPPORT_URL=http://127.0.0.1:3011`), `web/.env.example`.

**Produces:** table `public.support_sessions(id uuid pk, actor_id uuid, target_id uuid, school_id uuid, action text, ticket_hash text unique, ticket_expires_at timestamptz, session_id uuid, started_at timestamptz, expires_at timestamptz, ended_at timestamptz, created_at timestamptz default now())`. `action` is `login | password | remove | restore | delete`. `target_id` has no foreign key (log survives Delete). RLS enabled, no policies.

- [ ] Write the script's first check: service role inserts a row with `session_id` = a live session and `expires_at` in the past; `rpc('sg_session_alive')` with that session returns `false`. Run, expect FAIL.
- [ ] Write the migration: table, and `sg_session_alive()` additionally returns false when a `support_sessions` row has this `session_id` and (`ended_at is not null` or `expires_at <= now()`). Apply locally. Also run `select conrelid::regclass, confdeltype from pg_constraint where confrelid='public.profiles'::regclass and confdeltype='c';` and note any cascade table beyond `parent_students`, `staff_attendance`, `staff_salaries`, `payroll_slips` (add it to Task 4's block list).
- [ ] Run, expect PASS. Commit `feat(support): support_sessions table and expiry`.

### Task 2: Ticket, entry and exit

**Files:** Create `web/src/lib/support/host.ts`, `web/src/lib/support/server.ts`, `web/src/app/api/super-admin/support/ticket/route.ts`, `web/src/app/api/support/enter/route.ts`, `web/src/app/api/support/context/route.ts`; create `web/src/app/support/enter/page.tsx`; modify `RESERVED_SLUGS` (`lib/supabase/schoolExtras.ts`, add `support`).

**Produces:**
- `host.ts` (client and server safe): `supportUrl(): string | null`; `isSupportHost(host: string | null): boolean`; `signOutScope(host: string | null): { scope: "local" } | undefined`.
- `server.ts`: `loadSupportTarget(userId: string): Promise<{ ok: true; profile; school } | { ok: false; error: string }>` (refuses Super Admin, inactive, no school, deleted/locked/expired school, role in `enabled_roles` false; reuse `withBilling` as `apiGuard.ts` does).
- `POST /api/super-admin/support/ticket {userId}` → `{ticket}`; `requireApiAuth({allowedRoles:["superadmin"], requireWritable:true})`.
- `/support/enter` page (support host only): posts `"ready"` to `window.opener` (app origin), accepts `{ticket}` only from that origin, then same-origin `POST /api/support/enter {ticket}` → `{redirectTo: ROLE_HOME_ROUTE[role]}` and navigates. Same-origin, because `SameSite=Lax` cookies are not sent on a cross-site post.
- `GET /api/support/context` → `{support: null | {name, role, school, expiresAt}}`.

- [ ] Tests: non-Super-Admin ticket → 403; Super Admin target → 400; locked school → 400; enter on the app host → 404; wrong `Origin` → 403; two parallel posts of one ticket → exactly one 200; used ticket → 400; ticket older than 60 s → 400; good ticket → 200, cookie jar reaches `/api/auth/me` as the target; target's own earlier session still gets 200. Run, expect FAIL.
- [ ] Implement. `enter`: support host only; `Origin` must equal the support origin; consume with one `update ... set started_at = now() where ticket_hash = $h and started_at is null and ticket_expires_at > now() and ended_at is null returning`; re-run `loadSupportTarget`; end any support session already in this browser; email from `auth.admin.getUserById(target_id)`, then `auth.admin.generateLink({type:"magiclink", email})` then `verifyOtp({type:"magiclink", token_hash: data.properties.hashed_token})` on `createSupabaseServerClient()`; check the signed-in id equals `target_id`; store `session_id` (claim from the access token) and `expires_at`, and if that fails sign out locally and return an error; delete cookie `ilm_mw_v`.
- [ ] Run, expect PASS. Also note whether `generateLink` cancels a pending Forgot Password link and moves `last_sign_in_at`. Commit.

### Task 3: Support host behaviour

**Files:** Modify `web/src/middleware.ts` (no fast path on support host, and `apiGuard.ts` skips `GUARD_CACHE` there; `rpc("sg_session_alive")` false → local sign-out to `/{slug}/login`; both `signOut` calls use `signOutScope`), `web/src/app/api/auth/signout/route.ts` (scope; set `ended_at`), `web/src/app/api/auth/me/route.ts` (ended session → `user: null`), `web/src/app/api/auth/password/route.ts` (in a live support session: no current-password check and no `signOut({scope:"others"})`; the account settings screens hide the current-password field), `web/src/lib/services/supabaseAuth.ts:74,147` (scope), `web/src/components/auth/AuthProvider.tsx` (on support host build the session from the profile, replacing any stored one, since a new origin has none), `web/src/components/design/ShellFrame.tsx`, `web/src/styles/design-fixes.css`. Create `web/src/components/design/SupportBanner.tsx`.

**Consumes:** Task 2 `host.ts`, `GET /api/support/context`.
**Produces:** banner text `Support: signed in as <name> (<role>), <school>` with button **Exit** (sign out locally, `window.close()`, else stay on the school login).

- [ ] First test on the local DB whether `updateUser({password})` and `admin.updateUserById` end the user's other sessions by themselves. If either does, stop and tell the owner; never write to `auth.users` directly.
- [ ] Tests: after Exit the support jar gets 401 and the target's own jar 200; expired row → `/api/auth/me` returns `user:null` and a portal document request redirects; password change in support session keeps the target's jar at 200. Run, expect FAIL.
- [ ] Implement. Then `grep -rn "getUser()\|createSupabaseServerClient" web/src/app` and cover any signed-in route that skips `requireApiAuth`.
- [ ] Run, expect PASS. Commit.

### Task 4: Manage people (API)

**Files:** Create `web/src/app/api/super-admin/schools/[id]/users/route.ts`.

**Produces:**
- `GET` → `{roles: string[] (enabled), users: {id, name, email, campus: string|null, role, active}[]}` (use `fetchAllRows`).
- `PATCH {userId, action: "password"|"remove"|"restore"}` → `{password?: string}` from `generateTempPassword()`.
- `DELETE {userId}` → `{removed}`; 409 `"This person has payroll or attendance records. Use Remove instead."` when rows exist in `staff_salaries`, `payroll_slips` or `staff_attendance`; 409 for the School Owner account (`principal_email`); otherwise delete profile then auth user. Reuse the checks of the whole `DELETE` handler in `executive/staff/route.ts`, including the last-active-campus-admin lock (apply it to Remove too).

All: Super Admin only, user must belong to school `[id]`, never a Super Admin, one `support_sessions` row per action.

- [ ] Tests: wrong school → 404; non-Super-Admin → 403; password: old sign-in still 200, new password signs in, old password fails; remove: sign-in and API refused; restore: works again; delete with a salary row → 409 and user intact; delete Owner or last campus admin → 409; delete clean user → gone, log row remains. Run, expect FAIL.
- [ ] Implement. `remove` sets `profiles.is_active=false` with the admin client.
- [ ] Run, expect PASS. Commit.

### Task 5: Roles tab

**Files:** Create `web/src/components/super-admin/SchoolRolesPanel.tsx`; modify `web/src/components/super-admin/SchoolsBillingView.tsx` (`Dr.tab` adds `"roles"`, tab after Campuses with icon `users`).

**Consumes:** Task 2 ticket route, Task 4 routes.
**Produces:** `<SchoolRolesPanel schoolId={string} />`.

- [ ] Panel: one card per enabled role (labels from `ROLE_LABELS`) with count and **User** button. None active: disabled. One: log in directly. Several: searchable list (name, email, campus). Each person row, removed ones included: Log in, Change password, Remove or Restore, Delete. Remove and Delete confirm with `ConfirmPopup` naming person and school (Delete: "This cannot be undone. Parent-child links are removed, and classes and records lose this person's name."). New password shown once with a copy button.
- [ ] Log in: refuse if `isSupportHost(window.location.host)` or `supportUrl()` is null; `window.open(url, "ilm-support")` synchronously on click (blocked → toast); fetch ticket; open `${supportUrl()}/support/enter` in it, and on its `ready` message (check origin and source) fetch the ticket and `postMessage` it with that exact target origin; on error close the tab and toast the message.
- [ ] Verify: `npm run typecheck && npm run lint:tokens` pass; on 3011, each of the five roles opens in a new tab; log in as A then as B in the same tab, tab shows B and the Super Admin tab is unchanged; no console errors, drawer fine at 375px and 1440px. Commit.

### Task 6: Docs, cases, full check

**Files:** `CLAUDE.md` (new approved difference), `docs/modules/super-admin.md`, `docs/DEPLOYMENT.md` (second domain per environment, re-pointed on each staging deploy; Supabase "single session per user" must be off; `NEXT_PUBLIC_SUPPORT_URL` at build; Vercel sign-in once on staging), `docs/KNOWN_ISSUES.md` (no log screen), `docs/qa-cases/super-admin/test-cases.md` (use the `write-test-cases` skill).

- [ ] Write docs and cases; record Pass/Fail for those run.
- [ ] Run the script (`0 FAIL`), `npm run typecheck`, `npm run lint:tokens`, stop the dev server and `NODE_ENV=production npx next build`. Commit.
