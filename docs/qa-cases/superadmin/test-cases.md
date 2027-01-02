# Super Admin test cases

Result: Pass, Fail or Not run, with the date it was run. Not reviewed by the owner yet.

Type: **Smoke** runs after every change. **Regression** runs for the changed area and anything linked to it, and all of it before a release. **Security** runs with any change to sign-in, roles or APIs, and before a release.

## 1. Sign in and access
| ID | Type | What to do | Expected | Result (2026-12-25) |
|---|---|---|---|---|
| SA-AUTH-01 | Smoke | Sign in with the right password | Overview opens | Pass 2026-12-29 |
| SA-AUTH-02 | Smoke | Sign in with a wrong password | Error inside the login card | Pass 2026-12-29 |
| SA-AUTH-03 | Security | First sign-in with a temporary password | Overview opens; no forced change (owner, 2026-12-25) | Pass 2026-12-29 |
| SA-AUTH-04 | Smoke | Log out, then press Back | Login page; no data shown | Pass 2026-12-29 |
| SA-AUTH-05 | Security | A school user or a visitor opens a Super Admin page | Refused | Pass 2026-12-29 |
| SA-AUTH-06 | Security | The same users call each Super Admin API | 401 or 403, nothing changes | Pass 2026-12-29 |
| SA-AUTH-07 | Security | Forgot password | Reset email arrives; new password works | Pass 2026-12-29 |
| SA-AUTH-08 | Security | Create two schools and resend credentials | Every temporary password is different | Pass 2026-12-29 |
| SA-AUTH-09 | Smoke | Forgot password, set a new one, sign in | Overview opens | Pass |
| SA-AUTH-10 | Regression | School Owner uploads, then removes, a profile picture | Top bar shows it, also after reload; initials after removal | Pass |

## 2. Overview
| ID | Type | What to do | Expected | Result (2026-12-25) |
|---|---|---|---|---|
| SA-OVW-01 | Smoke | Compare school, student and campus counts with the database | Equal | Pass 2026-12-29 |
| SA-OVW-07 | Regression | School created with Students (approx.) 1200, none admitted | Total Students and the school list count 0 for it | Pass 2026-12-29 |
| SA-OVW-08 | Regression | Admit students, then delete or pass out one | Total Students and the school list change to match registered students | Pass 2026-12-29 |
| SA-OVW-02 | Smoke | One monthly and one yearly Active school | Monthly total = monthly amount + yearly amount / 12 | Pass 2026-12-29 |
| SA-OVW-03 | Regression | Trial and locked schools | Not in the monthly total or Billing Breakdown; both show the same total | Pass 2026-12-29 |
| SA-OVW-04 | Regression | Subscriptions ending table and its Monthly / Yearly filter | Only schools due within 7 days, overdue or locked | Pass 2026-12-29 |
| SA-OVW-05 | Regression | Click each card and button | Opens the matching page or drawer | Pass 2026-12-29 |
| SA-OVW-09 | Regression | Lock a school by hand | Labelled Locked (not Expired or overdue) in the alert strip and ending table | Pass 2026-12-29 |
| SA-OVW-06 | Regression | No schools at all | Empty states, no errors | Pass 2026-12-29 |
| SA-OVW-10 | Regression | One yearly (70,000) and one monthly (5,000) school: read Billing Breakdown | 70,000 / year, 5,000 / month; next payment is only the nearest school's fee; average 10,833 | Pass |
| SA-OVW-11 | Regression | Several schools due on the same nearest date; click "N schools" | Drawer lists each with its fee and the total; a name opens that school | Pass |
| SA-OVW-12 | Regression | Record a payment, open Overview | Billing And Revenue Progress shows it as invoiced and collected | Pass |

## 3. Add School
| ID | Type | What to do | Expected | Result (2026-12-25) |
|---|---|---|---|---|
| SA-ADD-01 | Regression | Save with required fields empty | Form error; nothing created | Pass 2026-12-29 |
| SA-ADD-02 | Regression | Amount empty, 0, negative, decimal, over 100,000,000 | Refused | Pass 2026-12-29 |
| SA-ADD-03 | Smoke | Monthly school | Saved; due date one month from today | Pass 2026-12-29 |
| SA-ADD-04 | Smoke | Yearly school | Saved; due date one year from today | Pass 2026-12-29 |
| SA-ADD-05 | Regression | Untick some features | Off for that school only | Pass 2026-12-29 |
| SA-ADD-16 | Regression | Add a school without touching features | AI Assistant unticked; new school has no chat button and `/api/mushir` refuses; existing schools unchanged | Pass 2026-12-29 |
| SA-ADD-06 | Regression | Untick Parent / Student | Role off; admissions still works | Pass 2026-12-29 |
| SA-ADD-07 | Regression | Multi campus with 3 campuses | 3 campuses created | Pass 2026-12-29 |
| SA-ADD-08 | Regression | Name or subdomain already used | Refused with a message | Pass 2026-12-29 |
| SA-ADD-09 | Security | Reserved subdomain (`teacher`, `owner`, `admin`) | Refused | Pass 2026-12-29 |
| SA-ADD-10 | Regression | Email with a domain that cannot receive mail | Refused | Pass 2026-12-29 |
| SA-ADD-11 | Smoke | Principal signs in with the emailed password | Overview opens; changing the password is optional | Pass 2026-12-29 |
| SA-ADD-12 | Regression | Click Create twice quickly | One school only | Pass 2026-12-29 |
| SA-ADD-13 | Regression | Close a filled form | Asks to discard | Pass 2026-12-29 |
| SA-ADD-14 | Regression | Upload a logo | Shows on the school's login page | Pass 2026-12-29 |
| SA-ADD-15 | Regression | Add a school without, then with, School Owner Name and Phone | Refused without; saved on the owner account and shown in the school drawer | Pass |

## 4. Schools list
| ID | Type | What to do | Expected | Result (2026-12-25) |
|---|---|---|---|---|
| SA-LIST-01 | Smoke | Search by name, city, subdomain | Matching schools | Pass 2026-12-29 |
| SA-LIST-02 | Regression | Each status tab, campus filter, Reset | Correct rows and counts | Pass 2026-12-29 |
| SA-LIST-03 | Regression | Fee and Next Invoice columns | Amount with per month or per year; an overdue school keeps its real due date | Pass 2026-12-29 |
| SA-LIST-04 | Regression | Export | File has all schools with Amount and Billing | Pass 2026-12-29 |

## 5. School drawer and Edit
| ID | Type | What to do | Expected | Result (2026-12-25) |
|---|---|---|---|---|
| SA-EDIT-01 | Smoke | Change each field, save, reload | All persist | Pass 2026-12-29 |
| SA-EDIT-02 | Regression | Clear an optional field (address) | Stays empty | Pass 2026-12-29 |
| SA-EDIT-03 | Regression | Open Edit and change nothing | Save is disabled, no spinner | Pass 2026-12-29 |
| SA-EDIT-04 | Regression | Change the amount | Saved; totals update | Pass 2026-12-29 |
| SA-EDIT-05 | Regression | Switch Monthly to Yearly | Saved; due date restarts from today | Pass 2026-12-29 |
| SA-EDIT-06 | Regression | Turn Parent off, edit something else | Parent stays off | Pass 2026-12-29 |
| SA-EDIT-07 | Regression | Change school owner email | Old email cannot sign in; new one can | Pass 2026-12-29 |
| SA-EDIT-08 | Regression | Duplicate name or subdomain through the API | Refused | Pass 2026-12-29 |
| SA-EDIT-09 | Regression | Resend credentials after a bounced email | New temporary password sent | Pass 2026-12-29 |
| SA-EDIT-11 | Regression | Change School Owner Name and Phone; enter an invalid phone through the API | Saved and shown in Edit; invalid phone refused | Pass |

## 6. Payment rule
Rule: signed out after 5 full days unpaid (fixed). A free trial's end date is its due date. Email defaults: reminder 2 days before and overdue email 1 day after are on; due-day and signed-out emails are off; days and texts are editable.

| ID | Type | What to do | Expected | Result (2026-12-25) |
|---|---|---|---|---|
| SA-PAY-01 | Regression | 3 days before due | No email, full access | Pass 2026-12-29 |
| SA-PAY-02 | Regression | 2 days before due (default) | One reminder email, even if the daily job runs twice | Pass 2026-12-29 |
| SA-PAY-03 | Regression | On the due date | Full access, no warning | Pass 2026-12-29 |
| SA-PAY-04 | Smoke | 1 to 5 days after due | One overdue email with the sign-out date; full access with that date in a banner | Pass 2026-12-29 |
| SA-PAY-05 | Smoke | 6 days after due | Cannot sign in; open sessions are signed out; APIs refused | Pass 2026-12-29 |
| SA-PAY-06 | Smoke | Mark Paid before and after sign-out | Due date moves one month or year from the old date (from today if still past); access returns | Pass 2026-12-29 |
| SA-PAY-07 | Regression | Click Mark Paid twice quickly | Counted once | Pass 2026-12-29 |
| SA-PAY-08 | Regression | Due 31 January, mark paid | Next due is the last day of February | Pass 2026-12-29 |
| SA-PAY-09 | Regression | Trial ends | Same rule; Mark Paid makes it Active | Pass 2026-12-29 |
| SA-PAY-10 | Regression | Lock School, then Mark Paid | Stays locked until Unlock School | Pass 2026-12-29 |
| SA-PAY-11 | Regression | Change Monthly or Yearly while overdue | Due date does not move | Pass 2026-12-29 |
| SA-PAY-12 | Security | Call the daily email job without its secret | Refused | Pass 2026-12-29 |
| SA-PAY-13 | Regression | Mark Paid with amount 0, a future date, or a non-picture file | Refused; nothing changes | Pass 2026-12-29 |
| SA-PAY-14 | Smoke | Save a payment with a screenshot | Listed in Payment History; View opens the screenshot | Pass 2026-12-29 |
| SA-PAY-15 | Regression | Delete that school forever | Payment stays in the history | Pass 2026-12-29 |
| SA-PAY-16 | Regression | Search and Export on Payment History | Matching rows; total and file are correct | Pass 2026-12-29 |
| SA-PAY-17 | Regression | Filter by school, month paid, both, then Reset | Only matching payments; total and Export follow the filter | Pass |

## 7. Features and roles
| ID | Type | What to do | Expected | Result (2026-12-25) |
|---|---|---|---|---|
| SA-FEAT-01 | Regression | Turn each feature off, then open its page and API as that role | Hidden and refused | Pass 2026-12-29 |
| SA-FEAT-02 | Regression | Students And Admissions switch | Cannot be turned off | Pass 2026-12-29 |
| SA-FEAT-03 | Regression | Disable All, then Enable All | Database matches the screen | Pass 2026-12-29 |
| SA-FEAT-09 | Regression | Disable All, reload, check the database | Same modules off on screen and in the database | Pass |
| SA-FEAT-04 | Regression | Turn one feature off for one campus | Only that campus hides it (**API not enforced now**) | Pass 2026-12-29 |
| SA-FEAT-05 | Smoke | Turn off Parent, Accountant or Owner while that user is signed in | Sent to login; API 403 | Pass 2026-12-29 |
| SA-FEAT-06 | Regression | Parent off: School Admin admits a student with a parent email | Saved; no login, no email | Pass 2026-12-29 |
| SA-FEAT-07 | Regression | Parent on again: "Send Parent Logins" | Logins emailed; siblings share one; button disappears | Pass 2026-12-29 |
| SA-FEAT-08 | Regression | Parent off: link siblings with a shared login ticked | Linked; no login, no email | Pass 2026-12-29 |
| SA-FEAT-10 | Regression | Turn Examinations off, sign in as School Admin, open Exams And Results by menu and address | Not in the menu; page shows turned off; exam marks API empty | Pass |
| SA-FEAT-11 | Regression | Feature Toggles lists AI Assistant; School Admin asks it a question; switch it off | Answer uses the school's own records; off removes the button and the API refuses | Pass 2026-12-29 |
| SA-FEAT-12 | Regression | Open Feature Toggles with no school, then add one with Add School | Module list without switches; drawer stays open after saving; page then shows the school with switches | Not run |

## 8. Campuses
| ID | Type | What to do | Expected | Result (2026-12-25) |
|---|---|---|---|---|
| SA-CAMP-01 | Regression | Add, edit, reload | Persists | Pass 2026-12-29 |
| SA-CAMP-02 | Regression | Duplicate short code | Refused | Pass 2026-12-29 |
| SA-CAMP-03 | Regression | Delete a campus with students | Blocked | Pass 2026-12-29 |
| SA-CAMP-04 | Regression | Delete an empty campus with an admin | Admin moves to another campus | Pass 2026-12-29 |
| SA-CAMP-05 | Regression | Delete the last campus | Blocked | Pass 2026-12-29 |

## 9. Delete and restore
| ID | Type | What to do | Expected | Result (2026-12-25) |
|---|---|---|---|---|
| SA-DEL-01 | Smoke | Delete with a reason | In Deleted Schools; its users cannot sign in | Pass 2026-12-29 |
| SA-DEL-02 | Smoke | Restore | Same data and the same status (**status shows wrong until reload**) | Pass 2026-12-29 |
| SA-DEL-03 | Regression | Delete forever | Data and logins removed | Pass 2026-12-29 |
| SA-DEL-04 | Regression | Days-left counter | Counts from today | Pass 2026-12-29 |
| SA-DEL-05 | Regression | Backup and list export | Files open with correct rows | Pass 2026-12-29 |

## 10. Rule page, Revenue, Guides, Settings
| ID | Type | What to do | Expected | Result (2026-12-25) |
|---|---|---|---|---|
| SA-RULE-01 | Regression | Change reminder days, sender name, reply-to and a text; save; reload | All persist | Pass |
| SA-RULE-02 | Regression | Reminder days 3, then run the daily job 4 and 3 days before due | Sent only at 3 days, with the saved name, reply-to and filled-in text; second run sends nothing | Pass |
| SA-RULE-03 | Regression | Turn each email on, then off | On: sent once on its day. Off: not sent | Pass 2026-12-29 |
| SA-RULE-04 | Regression | Days 0, 15 or 2.5, bad address, empty subject | Refused; nothing saved | Pass |
| SA-RULE-05 | Security | A school user calls the email settings API | Refused | Pass 2026-12-29 |
| SA-REV-01 | Regression | Expected subscription with monthly and yearly schools | Yearly counted as one twelfth | Pass 2026-12-29 |
| SA-REV-02 | Regression | Export with nothing recorded or owed | "Nothing to export" | Pass 2026-12-29 |
| SA-REV-03 | Regression | Record a payment, open Revenue And Growth, export; switch Paid / Unpaid | MoM change, graph and CSV include it; no ledger table | Pass 2026-12-29 |
| SA-UI-07 | Regression | Upload buttons (Mark Paid, logo, picture) and School search box | Same button style with upload icon; no "/" badge | Pass 2026-12-29 |
| SA-GUIDE-01 | Regression | Add a guide by upload, edit, remove it (built-in and link guides not listed); the role sees it | Correct role only; duration matches the file |  |
| SA-GUIDE-04 | Regression | Open How To Use as Super Admin and as a school role | Only uploaded videos, sidebar order, video frame on each; no Start here |  |
| SA-GUIDE-05 | Regression | Play an uploaded guide | Video and buttons only; no key steps or about. School role: no role name, no Close button |  |
| SA-GUIDE-02 | Regression | Upload a video over 50 MB or a wrong type | Refused | Pass 2026-12-29 |
| SA-GUIDE-03 | Regression | Open Add Video Guide; add without a video; edit a link guide and save | Only Video, Title, Show to, Module; no Super Admin tab or Show to option, page opens on School Owner; Module matches that role's sidebar, same order; "Choose a video file."; link, steps and summary kept | Pass 2026-12-30 |
| SA-SET-01 | Regression | Change name, phone, picture; reload | Persists | Pass 2026-12-29 |
| SA-SET-02 | Regression | Change password | New works, old does not, other devices signed out | Pass 2026-12-29 |

## 11. Every page
| ID | Type | What to do | Expected | Result (2026-12-25) |
|---|---|---|---|---|
| SA-UI-01 | Regression | Widths 1440, 1024, 768, 375 | No sideways scroll or cut text | Pass |
| SA-UI-02 | Regression | Menu, bell, profile menu, Ctrl+K | Open, work, close with Esc | Pass |
| SA-UI-03 | Regression | Save while offline | Error shown, nothing claims success | Pass 2026-12-29 |
| SA-UI-04 | Regression | Data fails to load | "Could Not Load Data" with Try Again | Pass 2026-12-29 |
| SA-UI-05 | Smoke | Watch the console on every page | No errors | Pass 2026-12-29 |
| SA-UI-06 | Regression | Keyboard only: tab through forms and drawers | Everything reachable | Pass 2026-12-29 |

## Not built, so no cases yet
Monthly or yearly invoices, deletion after 30 days, online payment; Revenue And Growth does not use payment records yet.

SA-EXP-F1 (Regression, Not run): filter or search, then export CSV on Schools (search, status, campus type), Deleted Schools (search); rows match the screen.

## Staging real-user run, Day 1 (2026-12-30)

| ID | Tag | Do | Expect | Result |
|---|---|---|---|---|
| SA-ADD-MAIL-01 | Regression | Add School when the server cannot send e-mail | Error toast "Onboarding email not sent"; success toast does not claim it was sent | Pass 2026-12-30 (local) |

## Open-bug retest (2026-12-30)

| ID | Tag | Do | Expect | Result |
|---|---|---|---|---|
| SA-RESTORE-01 | Regression | Lock a school, delete it, Restore, open Schools | Shows Locked, same as the database | Pass 2026-12-30 (local) |
| SA-TRIAL-01 | Regression | Set a school Active, then Trial; lock and set Trial again | Active has no trial end; a new trial ends in 15 days; a locked trial keeps its days | Pass 2027-01-01 (staging, new trial and Active; locked trial local only) |
| SA-TRIAL-02 | Regression | School paid ahead: set Trial, then Active. Repeat with a due date sooner than one cycle | Later paid date kept; sooner date becomes one cycle from today | Pass 2027-01-01 (local) |
| SA-LOG-01 | Regression | Lock a school, reload, open its drawer | Activity keeps the entry | Pass 2027-01-01 (staging) |
| SA-CAMP-LEN-01 | Regression | Save a campus name over 120 or city over 80 characters (Super Admin, School Owner API) | 400, nothing cut or saved | Pass 2026-12-30 (local, API) |
| SA-HOOK-01 | Security | POST a batch of bounce events to the Brevo webhook with its token | 200; non-JSON 400 | Pass 2026-12-30 (local) |
| SA-URL-01 | Regression | Signed in, open an unknown address under each portal | Redirects to that portal's Overview | Pass 2026-12-31 (staging) |
| SA-LOCK-DAY-01 | Security | Set a school's due date 5 then 6 days back; Mark Paid | Day 5 signs in with a warning; day 6 refused, open sessions too; returns after payment | Pass 2026-12-31 (staging) |

| ID | Tag | Steps | Expected | Result |
|---|---|---|---|---|
| SA-SESSION-END-01 | Security | Revoke the session on the server, then save anything | Login page; "Your session ended. Sign in again." | Pass 2027-01-01 (staging) |

## Support login
Runner: `web/scripts/qa-knowledge/support-login.cjs` (`ONLY=ui` for the browser checks).

| ID | Tag | Steps | Expected | Result |
|---|---|---|---|---|
| SA-SUP-01 | Smoke | Schools > school drawer > Roles, then the log in icon beside a person | Every account listed by role, searchable; one click opens that portal in a new tab on the second address with the banner | Pass 2027-01-02 (local) |
| SA-SUP-02 | Regression | Log in as a second person while a support tab is open | Same tab is reused and shows the new person; Super Admin tab stays signed in | Pass 2027-01-02 (local) |
| SA-SUP-03 | Smoke | Press Exit in the banner | Support tab closes; exit recorded | Pass 2027-01-02 (local) |
| SA-SUP-04 | Security | Log in as a person who is already signed in, then Exit | Their own session stays signed in | Pass 2027-01-02 (local) |
| SA-SUP-05 | Security | Ask for a ticket as a school user, for a Super Admin, or for a locked school | Refused | Pass 2027-01-02 (local) |
| SA-SUP-06 | Security | Use a ticket twice, at once, after 60 s, on the main address or from another origin | Only one use on the second address; all others refused | Pass 2027-01-02 (local) |
| SA-SUP-07 | Security | Keep a support session past 1 hour | API 401, portal goes to the school login; real user unaffected | Pass 2027-01-02 (local) |
| SA-SUP-08 | Security | Change the password in a support session | Refused; real user stays signed in | Pass 2027-01-02 (local) |
| SA-SUP-09 | Regression | Roles list | Enabled roles and active accounts of that school only; role without one reads No active account | Pass 2027-01-02 (local) |
| SA-SUP-10 | Regression | Log in as Owner, Admin, Accountant, Teacher and Parent | Each portal opens as that account | Pass 2027-01-02 (local) |
| SA-SUP-11 | Regression | Roles tab with NEXT_PUBLIC_SUPPORT_URL unset; mock mode | Buttons off with a hint; mock mode has no Roles tab | Not run in full (URL unset Pass 2027-01-02 local; mock mode not run) |
| SA-SUP-12 | Regression | In each portal opened by support, save something | Same actions as that account, no more | Pass 2027-01-02 (staging) |
| SA-SUP-13 | Smoke | Each school role signs in on the main address, reloads, logs out | As before; no support banner | Pass 2027-01-02 (local) |
| SA-SUP-14 | Security | Change password on the main address with a second device signed in | Password changes; the other device is signed out | Pass 2027-01-02 (local) |
| SA-SUP-15 | Security | Remove the person or lock the school after the ticket, before entry | Refused | Pass 2027-01-02 (local) |
| SA-SUP-16 | Regression | Support banner at 375px | Text and Exit fully visible, clear of the bottom bar and AI button | Pass 2027-01-02 (local) |
| SA-MAIL-01 | Regression | Send a password reset, welcome, billing status and billing reminder e-mail | Same layout in each: school name bar, title, details table or button, plain link under the button; readable on a phone | Not run |
| SA-LOGO-01 | Security | Save a school logo that is a link to another website (Add School, school drawer) | Refused; only an uploaded picture is kept | Pass 2027-01-02 (staging) |
| SA-LOG-FIND-01 | Regression | New browser opens a school page while signed out, types the school address on `/login` | School sign-in opens; after signing in, the page asked for opens. Reserved or invalid words are refused | Pass 2027-01-02 (local) |
| SA-SEC-CSP-01 | Security | Open every role's pages, print a result card, play a video guide | Nothing is blocked by the content security policy | Pass 2027-01-02 (local production build) |
| SA-SUP-17 | Regression | School drawer, Roles tab, after support logins | Recent support logins list: person, role, time, Active/Ended/Expired | Pass 2027-01-02 (local) |
| SA-SEC-COOKIE-01 | Security | Each role signs in, reloads, token expires, signs out; read cookies and storage from the page | Token never readable by page scripts; stays signed in; renewed; sign-out removes it | Pass 2027-01-02 (local) |
| SA-SEC-COOKIE-02 | Security | Another site or a made-up token posts to `/api/auth/session` | Refused | Pass 2027-01-02 (local) |
