# Teacher: test marks

| ID | Tag | Screen | Expected | Result |
|---|---|---|---|---|
| TC-TM-01 | Regression | Tests And Exams > Marks | From the test day, own test: per-student marks save (not above total); test becomes Completed with average | Pass 2026-12-26 |
| TC-TM-02 | Security | Test marks API | A teacher cannot write marks of a test someone else scheduled (403) | Pass 2026-12-26 |
| AD-TEST-TYPE | Regression | School Admin > Tests And Exams > Schedule > Type | Daily Test and Weekly Test are offered | Pass 2026-12-26 |
| TC-TM-03 | Regression | Marks above the total, negative, text, before the test day, student of another class | All refused; valid marks (including 0) update average and pass rate | Pass 2026-12-26 |
