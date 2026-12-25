# School Owner test cases

| ID | Tag | Steps | Expected | Result |
|---|---|---|---|---|
| SO-CAMP-01 | Regression | Explore a campus and click each of the six cards | Its sidebar page opens (Students, Staff, Fees, Expenses, Attendance, Results) with that campus filtered | Pass 2026-12-25 |
| SO-CAMP-02 | Regression | Campus list, campus view, Overview, Staff, Edit Campus, export | No campus code anywhere | Pass 2026-12-25 (part: campus view and the six pages) |
| SO-OVW-01 | Regression | Overview of a school with more than 5 campuses: Top 5, Needs Attention, View All | 5 rows at most, school-wide ranks, message when nothing to compare; View All opens Campus Selector | Pass 2026-12-25 (part: no-data school; weakest order not run) |
| SO-OVW-02 | Regression | Syllabus progress with more than 5 campuses: Show All, Show Less | 5 furthest behind first; all after Show All | Not run |
