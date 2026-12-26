# Super Admin test cases

Result: Pass, Fail or Not run, with the date it was run. Not reviewed by the owner yet.

Type: **Smoke** runs after every change. **Regression** runs for the changed area and anything linked to it, and all of it before a release. **Security** runs with any change to sign-in, roles or APIs, and before a release.

## 1. Sign in and access
| ID | Type | What to do | Expected | Result (2026-12-25) |
|---|---|---|---|---|
| SA-AUTH-01 | Smoke | Sign in with the right password | Overview opens | Pass |
| SA-AUTH-02 | Smoke | Sign in with a wrong password | Error inside the login card | Pass |
| SA-AUTH-03 | Security | First sign-in with a temporary password | Overview opens; no forced change (owner, 2026-12-25) | Pass |
| SA-AUTH-04 | Smoke | Log out, then press Back | Login page; no data shown | Pass |
| SA-AUTH-05 | Security | A school user or a visitor opens a Super Admin page | Refused | Pass |
| SA-AUTH-06 | Security | The same users call each Super Admin API | 401 or 403, nothing changes | Pass (part: main APIs only) |
| SA-AUTH-07 | Security | Forgot password | Reset email arrives; new password works | Pass (part: email delivery not) |
| SA-AUTH-08 | Security | Create two schools and resend credentials | Every temporary password is different | Pass |
| SA-AUTH-09 | Smoke | Forgot password, set a new one, sign in | Overview opens | Pass |
| SA-AUTH-10 | Regression | School Owner uploads, then removes, a profile picture | Top bar shows it, also after reload; initials after removal | Pass |

## 2. Overview
| ID | Type | What to do | Expected | Result (2026-12-25) |
|---|---|---|---|---|
| SA-OVW-01 | Smoke | Compare school, student and campus counts with the database | Equal | Pass |
| SA-OVW-07 | Regression | School created with Students (approx.) 1200, none admitted | Total Students and the school list count 0 for it | Pass |
| SA-OVW-08 | Regression | Admit students, then delete or pass out one | Total Students and the school list change to match registered students | Pass |
| SA-OVW-02 | Smoke | One monthly and one yearly Active school | Monthly total = monthly amount + yearly amount / 12 | Pass |
| SA-OVW-03 | Regression | Trial and locked schools | Not in the monthly total or Billing Breakdown; both show the same total | Pass |
| SA-OVW-04 | Regression | Subscriptions ending table and its Monthly / Yearly filter | Only schools due within 7 days, overdue or locked | Pass |
| SA-OVW-05 | Regression | Click each card and button | Opens the matching page or drawer | Pass |
| SA-OVW-09 | Regression | Lock a school by hand | Labelled Locked (not Expired or overdue) in the alert strip and ending table | Pass |
| SA-OVW-06 | Regression | No schools at all | Empty states, no errors | Pass |
| SA-OVW-10 | Regression | One yearly (70,000) and one monthly (5,000) school: read Billing Breakdown | 70,000 / year, 5,000 / month; next payment is only the nearest school's fee; average 10,833 | Pass |
| SA-OVW-11 | Regression | Several schools due on the same nearest date; click "N schools" | Drawer lists each with its fee and the total; a name opens that school | Pass |
| SA-OVW-12 | Regression | Record a payment, open Overview | Billing And Revenue Progress shows it as invoiced and collected | Pass |

## 3. Add School
| ID | Type | What to do | Expected | Result (2026-12-25) |
|---|---|---|---|---|
| SA-ADD-01 | Regression | Save with required fields empty | Form error; nothing created | Pass |
| SA-ADD-02 | Regression | Amount empty, 0, negative, decimal, over 100,000,000 | Refused | Pass |
| SA-ADD-03 | Smoke | Monthly school | Saved; due date one month from today | Pass |
| SA-ADD-04 | Smoke | Yearly school | Saved; due date one year from today | Pass |
| SA-ADD-05 | Regression | Untick some features | Off for that school only | Pass |
| SA-ADD-06 | Regression | Untick Parent / Student | Role off; admissions still works | Pass |
| SA-ADD-07 | Regression | Multi campus with 3 campuses | 3 campuses created | Pass |
| SA-ADD-08 | Regression | Name or subdomain already used | Refused with a message | Pass |
| SA-ADD-09 | Security | Reserved subdomain (`teacher`, `owner`, `admin`) | Refused | Pass |
| SA-ADD-10 | Regression | Email with a domain that cannot receive mail | Refused | Pass |
| SA-ADD-11 | Smoke | Principal signs in with the emailed password | Overview opens; changing the password is optional | Pass |
| SA-ADD-12 | Regression | Click Create twice quickly | One school only | Pass |
| SA-ADD-13 | Regression | Close a filled form | Asks to discard | Pass |
| SA-ADD-14 | Regression | Upload a logo | Shows on the school's login page | Pass |
| SA-ADD-15 | Regression | Add a school without, then with, School Owner Name and Phone | Refused without; saved on the owner account and shown in the school drawer | Pass |

## 4. Schools list
| ID | Type | What to do | Expected | Result (2026-12-25) |
|---|---|---|---|---|
| SA-LIST-01 | Smoke | Search by name, city, subdomain | Matching schools | Pass (part: name, subdomain only) |
| SA-LIST-02 | Regression | Each status tab, campus filter, Reset | Correct rows and counts | Pass |
| SA-LIST-03 | Regression | Fee and Next Invoice columns | Amount with per month or per year; an overdue school keeps its real due date | Pass |
| SA-LIST-04 | Regression | Export | File has all schools with Amount and Billing | Pass |

## 5. School drawer and Edit
| ID | Type | What to do | Expected | Result (2026-12-25) |
|---|---|---|---|---|
| SA-EDIT-01 | Smoke | Change each field, save, reload | All persist | Pass (part: name, city, address, assistant, amount) |
| SA-EDIT-02 | Regression | Clear an optional field (address) | Stays empty | Pass |
| SA-EDIT-03 | Regression | Open Edit and change nothing | Save is disabled, no spinner | Pass |
| SA-EDIT-04 | Regression | Change the amount | Saved; totals update | Pass |
| SA-EDIT-05 | Regression | Switch Monthly to Yearly | Saved; due date restarts from today | Pass |
| SA-EDIT-06 | Regression | Turn Parent off, edit something else | Parent stays off | Pass |
| SA-EDIT-07 | Regression | Change school owner email | Old email cannot sign in; new one can | Pass |
| SA-EDIT-08 | Regression | Duplicate name or subdomain through the API | Refused | Pass |
| SA-EDIT-09 | Regression | Resend credentials after a bounced email | New temporary password sent | Pass (part: email delivery not) |
| SA-EDIT-11 | Regression | Change School Owner Name and Phone; enter an invalid phone through the API | Saved and shown in Edit; invalid phone refused | Pass |

## 6. Payment rule
Rule: signed out after 5 full days unpaid (fixed). A free trial's end date is its due date. Email defaults: reminder 2 days before and overdue email 1 day after are on; due-day and signed-out emails are off; days and texts are editable.

| ID | Type | What to do | Expected | Result (2026-12-25) |
|---|---|---|---|---|
| SA-PAY-01 | Regression | 3 days before due | No email, full access | Pass |
| SA-PAY-02 | Regression | 2 days before due (default) | One reminder email, even if the daily job runs twice | Pass |
| SA-PAY-03 | Regression | On the due date | Full access, no warning | Pass |
| SA-PAY-04 | Smoke | 1 to 5 days after due | One overdue email with the sign-out date; full access with that date in a banner | Pass |
| SA-PAY-05 | Smoke | 6 days after due | Cannot sign in; open sessions are signed out; APIs refused | Pass |
| SA-PAY-06 | Smoke | Mark Paid before and after sign-out | Due date moves one month or year from the old date (from today if still past); access returns | Pass |
| SA-PAY-07 | Regression | Click Mark Paid twice quickly | Counted once | Pass |
| SA-PAY-08 | Regression | Due 31 January, mark paid | Next due is the last day of February | Pass |
| SA-PAY-09 | Regression | Trial ends | Same rule; Mark Paid makes it Active | Pass |
| SA-PAY-10 | Regression | Lock School, then Mark Paid | Stays locked until Unlock School | Pass |
| SA-PAY-11 | Regression | Change Monthly or Yearly while overdue | Due date does not move | Pass |
| SA-PAY-12 | Security | Call the daily email job without its secret | Refused | Pass |
| SA-PAY-13 | Regression | Mark Paid with amount 0, a future date, or a non-picture file | Refused; nothing changes | Pass |
| SA-PAY-14 | Smoke | Save a payment with a screenshot | Listed in Payment History; View opens the screenshot | Pass |
| SA-PAY-15 | Regression | Delete that school forever | Payment stays in the history | Pass |
| SA-PAY-16 | Regression | Search and Export on Payment History | Matching rows; total and file are correct | Pass |
| SA-PAY-17 | Regression | Filter by school, month paid, both, then Reset | Only matching payments; total and Export follow the filter | Pass |

## 7. Features and roles
| ID | Type | What to do | Expected | Result (2026-12-25) |
|---|---|---|---|---|
| SA-FEAT-01 | Regression | Turn each feature off, then open its page and API as that role | Hidden and refused | Pass (part: owner notices and campus list still answer) |
| SA-FEAT-02 | Regression | Students And Admissions switch | Cannot be turned off | Pass (part: API only) |
| SA-FEAT-03 | Regression | Disable All, then Enable All | Database matches the screen | Pass |
| SA-FEAT-09 | Regression | Disable All, reload, check the database | Same modules off on screen and in the database | Pass |
| SA-FEAT-04 | Regression | Turn one feature off for one campus | Only that campus hides it (**API not enforced now**) | Pass (part: tested as School Admin only) |
| SA-FEAT-05 | Smoke | Turn off Parent, Accountant or Owner while that user is signed in | Sent to login; API 403 | Pass (part: accountant only) |
| SA-FEAT-06 | Regression | Parent off: School Admin admits a student with a parent email | Saved; no login, no email | Pass |
| SA-FEAT-07 | Regression | Parent on again: "Send Parent Logins" | Logins emailed; siblings share one; button disappears | Pass |
| SA-FEAT-08 | Regression | Parent off: link siblings with a shared login ticked | Linked; no login, no email | Pass |
| SA-FEAT-10 | Regression | Turn Examinations off, sign in as School Admin, open Exams And Results by menu and address | Not in the menu; page shows turned off; exam marks API empty | Pass |
| SA-FEAT-11 | Regression | Feature Toggles lists AI Assistant; School Admin asks it a question; switch it off | Answer uses the school's own records; off removes the button and the API refuses | Pass (part: School Admin, desktop) |

## 8. Campuses
| ID | Type | What to do | Expected | Result (2026-12-25) |
|---|---|---|---|---|
| SA-CAMP-01 | Regression | Add, edit, reload | Persists | Pass |
| SA-CAMP-02 | Regression | Duplicate short code | Refused | Pass |
| SA-CAMP-03 | Regression | Delete a campus with students | Blocked | Pass |
| SA-CAMP-04 | Regression | Delete an empty campus with an admin | Admin moves to another campus | Pass |
| SA-CAMP-05 | Regression | Delete the last campus | Blocked | Pass |

## 9. Delete and restore
| ID | Type | What to do | Expected | Result (2026-12-25) |
|---|---|---|---|---|
| SA-DEL-01 | Smoke | Delete with a reason | In Deleted Schools; its users cannot sign in | Pass |
| SA-DEL-02 | Smoke | Restore | Same data and the same status (**status shows wrong until reload**) | Pass |
| SA-DEL-03 | Regression | Delete forever | Data and logins removed | Pass |
| SA-DEL-04 | Regression | Days-left counter | Counts from today | Pass |
| SA-DEL-05 | Regression | Backup and list export | Files open with correct rows | Pass (part: backup only) |

## 10. Rule page, Revenue, Guides, Settings
| ID | Type | What to do | Expected | Result (2026-12-25) |
|---|---|---|---|---|
| SA-RULE-01 | Regression | Change reminder days, sender name, reply-to and a text; save; reload | All persist | Pass |
| SA-RULE-02 | Regression | Reminder days 3, then run the daily job 4 and 3 days before due | Sent only at 3 days, with the saved name, reply-to and filled-in text; second run sends nothing | Pass |
| SA-RULE-03 | Regression | Turn each email on, then off | On: sent once on its day. Off: not sent | Pass (part: before-due switch-off not tried) |
| SA-RULE-04 | Regression | Days 0, 15 or 2.5, bad address, empty subject | Refused; nothing saved | Pass |
| SA-RULE-05 | Security | A school user calls the email settings API | Refused | Pass |
| SA-REV-01 | Regression | Expected subscription with monthly and yearly schools | Yearly counted as one twelfth | Pass |
| SA-REV-02 | Regression | Export with nothing recorded or owed | "Nothing to export" | Not run |
| SA-REV-03 | Regression | Record a payment, open Revenue And Growth, export; switch Paid / Unpaid | MoM change, graph and CSV include it; no ledger table | Not run |
| SA-UI-07 | Regression | Upload buttons (Mark Paid, logo, picture) and School search box | Same button style with upload icon; no "/" badge | Not run |
| SA-GUIDE-01 | Regression | Add, edit, remove a link guide; the role sees it | Correct role only | Pass |
| SA-GUIDE-02 | Regression | Upload a video over 50 MB or a wrong type | Refused | Pass |
| SA-SET-01 | Regression | Change name, phone, picture; reload | Persists | Pass |
| SA-SET-02 | Regression | Change password | New works, old does not, other devices signed out | Pass |

## 11. Every page
| ID | Type | What to do | Expected | Result (2026-12-25) |
|---|---|---|---|---|
| SA-UI-01 | Regression | Widths 1440, 1024, 768, 375 | No sideways scroll or cut text | Pass |
| SA-UI-02 | Regression | Menu, bell, profile menu, Ctrl+K | Open, work, close with Esc | Pass |
| SA-UI-03 | Regression | Save while offline | Error shown, nothing claims success (**fails now**) | Pass (part: school edit only) |
| SA-UI-04 | Regression | Data fails to load | "Could Not Load Data" with Try Again | Pass |
| SA-UI-05 | Smoke | Watch the console on every page | No errors | Pass (part: Super Admin pages) |
| SA-UI-06 | Regression | Keyboard only: tab through forms and drawers | Everything reachable | Pass (part: two drawers) |

## Not built, so no cases yet
Monthly or yearly invoices, deletion after 30 days, online payment; Revenue And Growth does not use payment records yet.

SA-EXP-F1 (Regression, Not run): filter or search, then export CSV on Schools (search, status, campus type), Deleted Schools (search); rows match the screen.
