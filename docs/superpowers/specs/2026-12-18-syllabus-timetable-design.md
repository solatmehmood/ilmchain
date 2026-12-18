# Syllabus and Timetable — design

Status: draft, awaiting approval. Date: 2026-12-18.
Flow approved by the user in conversation. Everything marked **(my call)** is a proposal, not something the user agreed to.

## 1. Intent

Schools need two things Ilmchain lacks today: a weekly timetable (who teaches what, when) and a syllabus (what must be taught, and how far each class has got). Both are core school operations. Teachers and parents ask for them first; Admin and the principal/owner need the progress roll-up to hold teachers accountable.

## 2. Goals

- Admin assigns subjects and a teacher to every class section (`class_subjects`).
- Admin builds a per-campus period schedule and a weekly grid per class section. The app blocks teacher double-booking.
- Admin (or the assigned teacher) defines the syllabus: units and topics per class subject per term.
- Teacher sees "my day", ticks topics covered with a date, and opens attendance/diary from a period.
- Tests pick topics from the syllabus instead of free text.
- Parent sees the child's week and covered/pending topics, including what an upcoming test covers.
- Admin and Executive (School Owner/Principal) see completion % per class, subject and campus.

## 3. Non-goals (v1)

- Substitute teachers, room booking, exam date-sheets, automatic timetable generation.
- Lesson plans, file attachments or learning material per topic.
- Changing existing free-text `subject` columns (`tests`, `diary_entries`, `online_classes`, `exam_marks`). They stay as text. New features read `class_subjects` names only for suggestions.
- Any change to other roles' existing pages beyond the hooks listed in section 6.

## 4. Anti-goals

- Must not break the existing ported pages or their QA baselines.
- Must not leak data across schools, campuses, or between families (RLS on every new table).
- A teacher must never edit another teacher's syllabus progress.

## 5. Constraints found in the code

- `classes_sections` has one `teacher_id` (class teacher) and no subject link; no subject master exists. Subjects are free text everywhere.
- Tenancy columns on every table: `school_id`, `campus_id`, `session_id`; RLS lives in `202612080002_rls_and_guards.sql`; later guard migrations follow the same pattern.
- Mock store is the default; Supabase mode only with `NEXT_PUBLIC_BACKEND=supabase`. Every feature needs both: a mock store in `lib/services/` and an API route + migration.
- Role pages were ported 1:1 from `design-preview/*-locked.html`. These two features have **no locked design**. New pages reuse the shared shell and kit (`components/design`, `ShellFrame`, `DesignDrawer` for modals, right-side drawer style). No new visual language. No raw hex (`lint:tokens`). Brand colours via the palette file.
- Feature gating by plan uses `FeatureKey` in `navigation.ts`. Add keys `syllabus` and `timetable` **(my call)**. Note: plan "included features" switches are currently saved but not applied (KNOWN_ISSUES); the new keys follow the same state until that is fixed.
- Memory rules: new git branch for the task, update module docs for every role touched, update `docs/KNOWN_ISSUES.md`, keep dummy data layout-only.

## 6. Design

### 6.1 Data model (new migration, next number after `202612230001`)

| Table | Key columns |
|---|---|
| `class_subjects` | `id`, school/campus/session ids, `class_id` → `classes_sections`, `subject` text, `teacher_id` → `profiles`, unique `(class_id, subject)` |
| `timetable_periods` | `id`, school/campus/session ids, `position` int, `label`, `start_time`, `end_time`, `is_break` bool, unique `(campus_id, session_id, position)` |
| `timetable_slots` | `id`, school/campus/session ids, `class_id`, `day` (1–6, Mon–Sat), `period_id`, `class_subject_id`; unique `(class_id, day, period_id)` |
| `syllabus_topics` | `id`, school/campus/session ids, `class_subject_id`, `term` text, `unit` text, `title`, `position` int |
| `topic_progress` | `topic_id`, `covered_on` date, `covered_by` → `profiles`, `note`; unique `(topic_id)` |

Teacher clash rule: a teacher cannot appear in two `timetable_slots` with the same `(day, period_id)` across classes of the same campus. Enforce in an API check **and** a DB trigger (same pattern as the money guards). Break periods cannot hold slots.

RLS:
- Admin: full CRUD within own campus; Executive: read across campuses.
- Teacher: read own `class_subjects`/slots, insert/update `topic_progress` only for topics of their own `class_subjects`.
- Parent: read-only, only rows for classes of their linked children.
- Accountant: no access.

### 6.2 Pages and API

| Role | Pages | Notes |
|---|---|---|
| Admin | `/admin/timetable`, `/admin/syllabus`; subject assignment in School Setup | setup + completion % |
| Teacher | `/teacher/timetable` ("my day" + week), `/teacher/syllabus` | tick topics; period → attendance/diary shortcut |
| Parent | `/parent/timetable`, `/parent/syllabus` | per selected child, read-only |
| Executive | cards on overview, per-campus completion % | read-only |

API routes mirror existing layout: `app/api/admin/{class-subjects,timetable,syllabus}`, `app/api/teacher/{timetable,syllabus-progress}`, `app/api/parent/{timetable,syllabus}`, `app/api/executive/syllabus-summary`. Guarded by `lib/supabase/apiGuard.ts`.

New nav items in `lib/config/navigation.ts` for the four roles, with `featureKey` gating. Modals use `DesignDrawer`.

### 6.3 Test integration

The test creation overlays (`TeacherOverlays.tsx` ~759, `AdminOverlays.tsx` ~2041) get a topic picker when the class subject has a syllabus; the free-text field remains as fallback. Selected titles are stored in the existing topics text, so no schema change to `tests` **(my call)**.

### 6.4 Completion %

`covered topics ÷ total topics` per class subject, for the active term. Class % = mean over its subjects. Campus % = mean over classes **(my call: unweighted)**.

## 7. Approaches considered

1. **New relational tables (chosen, my call).** Proper `class_subjects` link plus slot/topic tables. Enables clash checks, RLS per row, and roll-ups. Costs a migration, five tables, and a store for both backends.
2. **Store timetable/syllabus as JSON on `classes_sections`.** Smallest change, but no clash detection across classes, no row-level RLS, hard roll-ups. Rejected.
3. **Replace free-text `subject` columns with a subject master everywhere first.** Cleanest long-term but rewrites tests, diary, online classes and exam marks and risks regressions in five ported roles. Deferred; `class_subjects` is the stepping stone.

Build order **(my call)**: migration + RLS → `class_subjects` in School Setup → timetable → syllabus → test topic picker → Executive roll-up → docs. Admin setup lands first so teachers/parents have data to see.

## 8. Left to the builder

- Exact visual layout of the weekly grid and topic tree, inside the existing kit.
- Mock seed data (layout only; Beaconwood Academy).
- Mobile behaviour of the grid (horizontal scroll is acceptable, as for tables).
- Mock-mode clash check implementation (mirrors the DB trigger).
- QA: new spec baselines per role, then the one-role-at-a-time QA runs.

## 9. Open items for the user

- Does the rename Executive Principal → School Owner / Group Director land before or after this work? (Nav text will need the final label.) Assumed: after, separate branch.
- Timetable days: Mon–Sat assumed. Say if some campuses run Sun–Thu **(my call)**: make working days a campus setting later.
- Who may author syllabus: Admin always; assigned teacher too **(my call)**.
