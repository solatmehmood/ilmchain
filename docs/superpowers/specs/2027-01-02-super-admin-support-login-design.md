# Super Admin support login

## Intent
A school reports a problem. Super Admin enters that school as one of its roles and fixes it, with full access.

## What the user sees
- Super Admin > Schools > school drawer: a new **Roles** tab after Campuses, listing the school's enabled roles.
- Each role has a **User** button. One active person: opens at once. Several: pick from a searchable list (name, email, campus).
- The portal opens in a new tab on the support address, with a fixed banner: "Support: signed in as <name> (<role>), <school>" and **Exit**.
- The Super Admin tab stays signed in.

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
3. The new tab posts the ticket (not in the URL) to the support address.
4. The support address consumes the ticket, signs in as the target with the admin key (one-time token, never sent to the browser; no password read or changed, no email), sets the cookie there and opens the portal.
5. The row stores the session id. After 1 hour, or on Exit, the session is no longer valid.

## Rules
- Exit and Logout on the support address end only that session (`scope: "local"`), including the automatic sign-outs in middleware. The real user stays signed in.
- Password change is blocked in a support session.
- One support session per browser; a second one replaces the first.
- `NEXT_PUBLIC_SUPPORT_URL` sets the support address. Unset: the Roles tab buttons are disabled with a hint. Local: `127.0.0.1` beside `localhost`.
- One migration (`support_sessions`, session expiry check); logged in `docs/OPEN_ITEMS_LOG.md`, applied before the code.
- Staging and production each need the second address configured. Nothing is deployed without the owner's OK.

## Tests
- Each role opens in a new tab; Super Admin tab unchanged.
- Refused: non-Super-Admin caller, person from another school, Super Admin target, locked school, used or expired ticket.
- After Exit, the real user is still signed in on their own device.
- Session stops after 1 hour.

## Docs
CLAUDE.md, `docs/modules/super-admin.md`, Super Admin test cases.

## Left to the builder
Ticket format, banner styling (follows the app theme), picker layout.
