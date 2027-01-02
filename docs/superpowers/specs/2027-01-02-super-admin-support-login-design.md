# Super Admin support login

## Intent
A school reports a problem. Super Admin enters that school as one of its roles and fixes it, with full access.

## What the user sees
- Super Admin > Schools > school drawer: a new **Roles** tab after Campuses, listing the school's enabled roles.
- Each role has a **User** button. No active person: button disabled. One: opens at once. Several: pick from a searchable list (name, email, campus).
- The portal opens in a new tab on the support address, with a fixed banner: "Support: signed in as <name> (<role>), <school>" and **Exit**.
- The Super Admin tab stays signed in.

## Managing people (Roles tab)
Super Admin can do this for any user of any school, without entering the portal. Each person in a role's list has:
- **Change password:** sets a new temporary password, shown once. Their open sessions stay signed in; the new password is needed at their next sign-in.
- **Remove:** stops sign-in. Records stay. **Restore** undoes it.
- **Delete:** permanent. Confirmation popup naming the person and school. What happens to their records (marks, fees, diary, payroll) is checked per role before building; school records are never deleted silently.

Each action is recorded. Super Admin accounts cannot be targeted.

## Goals
- Full access as that person, on every school portal.
- Every entry recorded.

## Not doing
- No view-only mode, no log screen, no entering Super Admin accounts, no mock mode support.

## Approaches
1. **Real session as the chosen person (chosen).** Existing permissions work unchanged. Changes appear under that person's name.
2. **Stay Super Admin, "acting as".** Clearer identity, but every guard and permission rule changes; high leak risk.
3. **Reset or share passwords.** Locks the real user out, no trace. Rejected.

For the new tab: **second address (chosen)** for the same app and database, because one address holds one login. Replacing and restoring the Super Admin session was the other option.

## Mechanism
1. User button calls a Super Admin API. It checks: caller is Super Admin; target is active, not Super Admin, in that school; school not locked, deleted or expired; role enabled.
2. It records a `support_sessions` row (who, target, school, time) and returns a one-time ticket, valid 60 seconds.
3. The click opens one named tab at once (so it is not blocked as a popup), and the ticket is posted into it (not in the URL) to the support address. The same tab is reused for the next login.
4. The endpoint answers only on the support host. It consumes the ticket in one atomic update (stored hashed), re-checks target and school, signs in as the target with the admin key (one-time token, never sent to the browser; no password read or changed, no email), sets the cookie there and redirects (303, relative path) to the portal.
5. The row stores the session id. After 1 hour, or on Exit, the session is no longer valid: `sg_session_alive` returns false, and API guard, middleware and `/api/auth/me` all check it. Other routes that skip the guard are found and covered. `support_sessions` has RLS on with no policies (service role only). If a portal reads Supabase straight from the browser, the row rules must check expiry too.

## Rules
- Exit and Logout on the support address end only that session (`scope: "local"`), including every sign-out call (client service, signout API, middleware), through one shared helper. Normal logout is unchanged. The real user stays signed in.
- Inside a support session, password change is allowed and does not end the person's other sessions (the usual sign-out of other devices is skipped).
- One support session per browser; a second one replaces the first.
- `NEXT_PUBLIC_SUPPORT_URL` sets the support address. Unset: the Roles tab buttons are disabled with a hint. The button refuses when the current address is the support address. Local: whichever of `localhost` and `127.0.0.1` is not used for Super Admin.
- Links and emails sent from the support address still use `NEXT_PUBLIC_APP_URL`.
- Check that no form-submit security header blocks the ticket post.
- Check whether support login cancels the person's pending Forgot Password link or changes their last sign-in time; record it in the module doc.
- One migration (`support_sessions`, session expiry check); logged in `docs/OPEN_ITEMS_LOG.md`, applied before the code.
- Staging and production each need a second domain on the same project, re-pointed on each deploy. Staging is behind Vercel sign-in, so sign in there once on the second address first.
- Nothing is deployed without the owner's OK.

## Tests
- Each role opens in a new tab; Super Admin tab unchanged.
- Refused: non-Super-Admin caller, person from another school, Super Admin target, locked school, used or expired ticket.
- After Exit, the real user is still signed in on their own device.
- Session stops after 1 hour.

## Docs
CLAUDE.md, `docs/modules/super-admin.md`, Super Admin test cases.

## Left to the builder
Ticket format, banner styling (follows the app theme), picker layout.
