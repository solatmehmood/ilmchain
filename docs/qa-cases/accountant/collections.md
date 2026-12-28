# Accountant Collections

| ID | Tag | Case | Result |
|---|---|---|---|
| COL-1 | Smoke | Row or receipt number opens the receipt; Record Payment opens the drawer | |
| COL-2 | Regression | Search, month, method, class, Reset filter the list; Export follows them | |
| COL-3 | Regression | Record Payment and the method filter offer only Cash and Online (1Link); API rejects others (400) | |
| COL-4 | Regression | Class, month and search change billed, collected and balance cards; method changes the collected and students paid cards and the list, not billed or balance | |
| COL-5 | Regression | Record payment: reference and screenshot show only for Online (1Link); cash saves neither | |
| COL-6 | Smoke | Record payment: class narrows the names, changing it clears the student; searching a name shows their balance; several unpaid months show a Month selector | |
| COL-7 | Regression | Several unpaid months: a tile per month, ticking one ticks all older, the total updates; each is paid in full, dated today; one receipt per month with unique numbers | |
| COL-8 | Regression | Collect on a student row opens their form with no Class or Student dropdown | |

Rows with a blank Result were not run one by one; database-mode results are in `test-cases.md`.
