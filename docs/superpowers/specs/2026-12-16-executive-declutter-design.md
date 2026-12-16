# Executive Principal declutter (approved by the owner, 2026-12-16)

**Intent.** The owner finds Executive pages repetitive and crowded. Each page should show one kind of thing at a time, without repeated cards or buttons. School Admin QA starts after this.

**Changes.**
1. Overview "Open issues" card opens `/executive/ops` on the Issues tab. "Attendance today" opens the Students tab.
2. Campus Selector directory: remove the four stat cards. Table and filters stay.
3. Staff Directory: remove the School Admins card strip. Replace moves to the School Admin row's actions; a campus with no School Admin shows Assign School Admin in its table block. The covered/total stat stays.
4. Fees And Expenses: tabs Fees (stats, revenue chart, campus collection table, following the month filter) and Expenses (stats, chart, all records with pagination, expense type filter). One Add Expense button, in the page header. Remove the hardcoded Fee Defaulters sample table. Empty-state text names the selected month.
5. Attendance And Issues: tabs Students (today, term by campus), Staff (staff stat, date/role filters, marking, export), Issues (stats, chart, Issues Center with reply drawer).
6. Plain wording in Executive and School Admin UI: OpEx is shown as "Running costs" (bills, stationery, repairs), CapEx as "One-time purchases" (furniture, computers, vehicles). Stored values `OpEx` / `CapEx` and API contracts do not change.

**Approaches.** (a) Keep both issue surfaces, Issues tab plus Complaints And Feedback page: chosen, loses no feature. (b) Issues only on Complaints: rejected for now.

**Non-goals.** No data, API or schema changes. No other redesign.

**Constraints.** Owner-approved deviations from the locked design: record in the module docs, update affected QA cases. Shared kit and CSS variables only. No commit or deploy without the owner asking.
