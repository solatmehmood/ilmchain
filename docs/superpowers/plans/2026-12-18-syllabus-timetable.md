# Syllabus and Timetable Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add per-class subject/teacher assignment, a weekly timetable, and a syllabus with teacher-ticked progress, visible to Admin, Teacher, Parent and Executive.

**Architecture:** Five new relational tables (RLS + a teacher-clash trigger) behind new API routes under `web/src/app/api/{admin,teacher,parent,executive}`. Each role gets a React-context store with a mock path (default) and a Supabase path, following `adminStore.tsx`/`adminApi.ts`. Pure scheduling/completion logic lives in one dependency-free module so both backends share it and it is unit-tested with `node --test`.

**Tech Stack:** Next.js 15 App Router, React 19, TypeScript, Supabase (SQL migrations + RLS), shared design kit in `web/src/components/design`. Node 26 runs `.ts` tests natively (`node --test`); there is no jest/vitest in the repo and none is added.

**Spec:** `docs/superpowers/specs/2026-12-18-syllabus-timetable-design.md`

## Global Constraints

- New git branch first: `feat/syllabus-timetable` (branch-per-task rule). No commits to the current branch `chore/rename-skolgrid-to-ilmchain`.
- Migration file name: `supabase/migrations/202612240001_syllabus_timetable.sql` (latest existing is `202612230001`).
- Every new table carries `school_id`, `campus_id`, `session_id` and has RLS; nothing leaks across schools, campuses or families.
- Days: 1–6 = Mon–Sat. Teacher cannot hold two slots with the same `(day, period_id)` within a campus. Break periods hold no slots.
- Completion % = covered ÷ total topics per class subject (active term); class % = unweighted mean over its subjects; campus % = unweighted mean over classes.
- Plan feature keys `syllabus` and `timetable` added to `FeatureKey` in `web/src/lib/types/domain.ts`; nav items gated by them.
- UI: shared shell/kit only, modals as `DesignDrawer` (right-side), no raw hex (`npm run lint:tokens`), no new visual language. Never rename `sg-*` DOM ids. Dummy data is layout-only (Beaconwood Academy).
- Both backends: mock default; Supabase only with `NEXT_PUBLIC_BACKEND=supabase`. Every route uses `requireApiAuth` from `web/src/lib/supabase/apiGuard.ts` with `allowMockRead` where the sibling routes do.
- Existing free-text `subject` columns (`tests`, `diary_entries`, `online_classes`, `exam_marks`) are not changed. `tests` schema is not changed.
- Final gate per task: `cd web && npm run verify` passes. Do not commit unless the user asked; the commit steps below apply once they do.
- Docs obligation (module rule): update `docs/modules/<role>.md`, `docs/KNOWN_ISSUES.md`, `docs/progress/` and memory after the last task.

## Review Focus

- Teacher assigned to two classes in the same period (same campus): rejected with a clear message, in API and DB.
- Slot placed on a break period, or a class subject belonging to a different class than the slot: rejected.
- Class subject with zero topics: completion shows "—" (not 0% or NaN).
- Teacher ticks a topic of another teacher's class subject, or un-ticks a topic: forbidden for the first; un-tick allowed only for the same owner.
- Parent with two children in different classes sees each child's own timetable; a parent never sees another family's class data.
- Deleting a class subject or period that still has slots/topics: blocked with a message (no silent cascade of progress).

---

### Task 1: Branch, migration, RLS and clash trigger

**Files:**
- Create: `supabase/migrations/202612240001_syllabus_timetable.sql`
- Create: `web/scripts/sql/syllabus_timetable_check.sql`

**Interfaces:**
- Produces tables: `class_subjects(id, school_id, campus_id, session_id, class_id, subject, teacher_id)`, `timetable_periods(id, school_id, campus_id, session_id, position, label, start_time, end_time, is_break)`, `timetable_slots(id, school_id, campus_id, session_id, class_id, day, period_id, class_subject_id)`, `syllabus_topics(id, school_id, campus_id, session_id, class_subject_id, term, unit, title, position)`, `topic_progress(topic_id pk, covered_on, covered_by, note)`.
- Produces trigger `trg_timetable_slot_guard` raising `teacher_clash`, `break_period`, `class_mismatch`.

- [ ] **Step 1: Create branch.** `git checkout -b feat/syllabus-timetable`. Expected: `git branch --show-current` prints the new name.
- [ ] **Step 2: Write `syllabus_timetable_check.sql`** (run against local DB after `npm run db:start` + applying migrations). Assertions, each as a `DO $$ ... RAISE EXCEPTION` block: (a) inserting two slots for one teacher, same `(day, period_id)`, different classes → error message contains `teacher_clash`; (b) slot on a period with `is_break = true` → `break_period`; (c) slot whose `class_subject_id` belongs to another class → `class_mismatch`; (d) unique `(class_id, day, period_id)` violation; (e) as a `teacher` role, inserting `topic_progress` for a topic of another teacher's class subject is denied by RLS; (f) as a `parent` linked to student X, selecting `timetable_slots` returns only X's class rows.
- [ ] **Step 3: Run the check, expect FAIL** (tables missing): `psql "$LOCAL_DB_URL" -f web/scripts/sql/syllabus_timetable_check.sql`. Expected: `relation "class_subjects" does not exist`.
- [ ] **Step 4: Write the migration.** Tables per Interfaces with FKs to `schools`, `campuses`, `academic_sessions`, `classes_sections`, `profiles` (`on delete cascade` for school/campus/session, `restrict` for `class_subject_id` and `period_id` references so Review Focus last item holds). Unique `(class_id, subject)`, `(campus_id, session_id, position)`, `(class_id, day, period_id)`. `day` check 1–6. `timetable_slots` guard trigger (before insert/update) implements the three errors. RLS per spec 6.1: admin full CRUD in own campus; group read all campuses of the school; teacher read own class subjects/slots and insert/update/delete `topic_progress` only where `class_subjects.teacher_id = auth.uid()`; parent read via `parent_students` → `students.class_id`; accountant none. Follow helper/policy style of `202612080002_rls_and_guards.sql` and `202612180002_rls_initplan_speedup.sql` (wrap `auth.uid()` in `(select auth.uid())`).
- [ ] **Step 5: Apply and re-run the check; expect all assertions PASS.** `npx supabase db reset` in the local stack, then the Step 3 command. Expected: no exceptions, final `NOTICE: syllabus_timetable_check OK`.
- [ ] **Step 6: Commit** `git add supabase/migrations web/scripts/sql && git commit -m "feat(db): syllabus and timetable tables with RLS and clash guard"`.

### Task 2: Pure scheduling and completion logic

**Files:**
- Create: `web/src/lib/services/schedule.ts`
- Test: `web/src/lib/services/schedule.test.ts`

**Interfaces:**
- Produces (all pure, no imports from React/Supabase):
  - `type Slot = { classId: string; day: number; periodId: string; classSubjectId: string }`
  - `type ClassSubjectRef = { id: string; classId: string; subject: string; teacherId: string | null }`
  - `type Period = { id: string; position: number; start: string; end: string; isBreak: boolean }`
  - `findSlotError(slots: Slot[], candidate: Slot, subjects: ClassSubjectRef[], periods: Period[]): null | "teacher_clash" | "break_period" | "class_mismatch" | "duplicate"`
  - `completionPct(totalTopics: number, coveredTopics: number): number | null` (null when `totalTopics === 0`)
  - `rollup(pcts: (number | null)[]): number | null` (unweighted mean ignoring nulls; null if none)
  - `teacherDay(slots: Slot[], subjects: ClassSubjectRef[], periods: Period[], teacherId: string, day: number): Slot[]` sorted by period position
- Consumed by Tasks 4–10 and by the mock stores.

- [ ] **Step 1: Write failing tests** in `schedule.test.ts` using `node:test` + `node:assert/strict`: clash case returns `"teacher_clash"`; break period → `"break_period"`; slot subject of other class → `"class_mismatch"`; same class/day/period → `"duplicate"`; valid candidate → `null`; `completionPct(0,0)` is `null`, `completionPct(4,1)` is `25`, `completionPct(3,1)` is `33` (rounded); `rollup([50,null,100])` is `75`, `rollup([null])` is `null`; `teacherDay` returns only that teacher's slots in period order.
- [ ] **Step 2: Run, expect FAIL.** `cd web && node --test src/lib/services/schedule.test.ts`. Expected: cannot find module `./schedule.ts`.
- [ ] **Step 3: Implement** the five functions in `schedule.ts` (round percentages with `Math.round`).
- [ ] **Step 4: Run, expect PASS.** Same command; all tests pass.
- [ ] **Step 5: Commit** `git add web/src/lib/services/schedule*.ts && git commit -m "feat: pure timetable clash and syllabus completion logic"`.

### Task 3: Types, feature keys, navigation

**Files:**
- Modify: `web/src/lib/types/domain.ts` (extend `FeatureKey` at line 21 with `"syllabus" | "timetable"`; add row types `ClassSubject`, `TimetablePeriod`, `TimetableSlot`, `SyllabusTopic`, `TopicProgress` mirroring Task 1 columns in camelCase)
- Modify: `web/src/lib/config/navigation.ts` (admin, teacher, parent, executive nav arrays)
- Modify: `adminShellConfig.tsx`, `teacherShellConfig.tsx`, `parentShellConfig.tsx`, `executiveShellConfig.tsx` in their `components/<role>/` dirs: feature labels map (cf. `online: "Online Classes & Auto-Attendance"` in `adminShellConfig.tsx`), nav-id→feature table (cf. `{ id: "ad-online", f: "online" }`)
- Modify: SA feature toggle list/plan defaults wherever `online` is enumerated (grep `"online"` under `web/src/lib` and `components/superadmin`) so the two keys appear and default to on.

**Interfaces:**
- Produces nav ids: `ad-timetable`, `ad-syllabus`, `t-timetable`, `t-syllabus`, `p-timetable`, `p-syllabus`; hrefs `/admin/timetable`, `/admin/syllabus`, `/teacher/timetable`, `/teacher/syllabus`, `/parent/timetable`, `/parent/syllabus`; no executive nav item (cards only).
- Produces the five exported row types named above.

- [ ] **Step 1: Add types and keys**; run `cd web && npm run typecheck`. Expected: errors listing every exhaustive `Record<FeatureKey, …>` that needs the new keys.
- [ ] **Step 2: Fix each reported site** (labels, defaults, plan matrices) until `npm run typecheck` is clean.
- [ ] **Step 3: Add nav items** in the Academics group after Online Classes for each role, icon `"calendar"` for timetable and `"book"` for syllabus (use the existing icons in `components/design/icons.ts`; if absent, pick the nearest existing id, do not add new SVGs).
- [ ] **Step 4: Verify** `npm run verify`. Expected: pass. Visiting the new hrefs 404s for now.
- [ ] **Step 5: Commit** `git commit -am "feat: syllabus/timetable feature keys, types and nav"`.

### Task 4: Admin data layer and subject assignment

**Files:**
- Create: `web/src/app/api/admin/class-subjects/route.ts` (GET list by `campusId`, POST upsert `{classId, subject, teacherId}`, DELETE `?id=`; DELETE returns 409 when slots or topics exist)
- Create: `web/src/app/api/admin/timetable/route.ts` (GET `{periods, slots}` for `campusId`; POST/DELETE for periods and slots, body `{kind: "period" | "slot", …}`; slot writes call the same rules as `findSlotError`, returning 409 with the error code)
- Create: `web/src/app/api/admin/syllabus/route.ts` (GET topics+progress; POST/PATCH/DELETE topics; `allowedRoles: ["admin","teacher"]`, teacher limited to topics of own `class_subjects`)
- Modify: `web/src/lib/services/adminApi.ts` (client fns `fetchClassSubjects`, `saveClassSubject`, `fetchTimetable`, `saveSlot`, `savePeriod`, `fetchSyllabus`, `saveTopic`)
- Modify: `web/src/lib/services/adminStore.tsx` (state + actions + mock seed; expose `classSubjects`, `periods`, `slots`, `topics`, `progress`)
- Modify: `web/src/components/admin/SchoolSetupView.tsx` and `AdminOverlays.tsx` (subject assignment drawer per class: subject name + teacher select)
- Test: extend `schedule.test.ts` only if the route needs a new pure helper; route logic reuses `findSlotError`.

**Interfaces:**
- Consumes: `findSlotError`, row types from Tasks 2–3.
- Produces store API: `addClassSubject(c: {classId; subject; teacherId})`, `removeClassSubject(id)`, `upsertPeriod`, `removePeriod`, `placeSlot(s: Slot): string | null` (returns error code or null), `removeSlot`, `upsertTopic`, `removeTopic`.

- [ ] **Step 1: Mock seed**: add layout-only seed to the admin store (Beaconwood: 6 periods incl. 1 break, 3 class subjects per class for two classes, a handful of topics). Run `npm run typecheck`.
- [ ] **Step 2: Implement routes** with `requireApiAuth({ allowedRoles: ["admin"], allowMockRead: true })` (GET also `group`, `teacher`); in mock mode return the same shapes the store seeds. Scope every query by `guard.profile.school_id` and the admin's `campus_id`; use `currentSessionId`.
- [ ] **Step 3: API verification**: `npm run qa:api` extended case list in `scripts/qa-knowledge/api-matrix.cjs` for the new routes (admin 200, teacher write 403, parent 403, unauthenticated 401). Run `npm run dev`, then `npm run qa:api`. Expected: new rows PASS.
- [ ] **Step 4: UI**: "Subjects & teachers" section in School Setup class drawer; toasts via `lib/design/toasts.ts` for save/duplicate/blocked-delete. Use `DesignDrawer`.
- [ ] **Step 5: Verify** `npm run verify`; manually add/remove a subject in mock mode on :3010 (`admin.c1@beacons.edu` / `Beacons@2026`).
- [ ] **Step 6: Commit** `git add -A web && git commit -m "feat(admin): class subjects data layer and setup UI"`.

### Task 5: Admin timetable page

**Files:**
- Create: `web/src/components/admin/TimetableView.tsx`, `web/src/app/(portal)/admin/timetable/page.tsx` (cf. `(portal)/admin/online/page.tsx`)
- Modify: `AdminOverlays.tsx` (period editor drawer, slot picker drawer)
- Modify: `adminShellConfig.tsx` render map (`ad-timetable` → view) if the shell uses a lookup.

**Interfaces:**
- Consumes: store API from Task 4, `findSlotError`.
- Produces: grid UI; the same `TimetableGrid` component props `{ periods; slots; subjects; classId; onCell?(day, periodId) }` reused read-only in Teacher/Parent (put it in `web/src/components/design/TimetableGrid.tsx` so all roles share it).

- [ ] **Step 1: Build `TimetableGrid`** (days as columns Mon–Sat, periods as rows, break rows shaded, cell = subject + teacher short name). Pure presentational; horizontal scroll on phones like tables.
- [ ] **Step 2: Build `TimetableView`**: campus periods editor, class selector, grid, click cell → drawer to choose class subject; clash → error toast with the teacher's other class; clear slot action.
- [ ] **Step 3: Verify**: `npm run verify`; in browser as admin, build a week, force a clash, confirm the message and that nothing was saved. Run `npm run qa:layout` for 1920/1280/390 widths and open the screenshots (visual-review rule).
- [ ] **Step 4: Commit** `git commit -am "feat(admin): timetable page"`.

### Task 6: Admin syllabus page

**Files:**
- Create: `web/src/components/admin/SyllabusView.tsx`, `web/src/app/(portal)/admin/syllabus/page.tsx`
- Modify: `AdminOverlays.tsx` (topic/unit drawer)

**Interfaces:**
- Consumes: `topics`, `progress`, `completionPct`, `rollup`.
- Produces: class → subject → unit → topic tree with completion bars; used for the Executive roll-up pattern in Task 10.

- [ ] **Step 1: Build the tree view** with term tabs, per-subject `completionPct`, "—" for empty subjects.
- [ ] **Step 2: Topic drawer** (add/edit/reorder via `position`, delete topic blocked when progress exists unless confirmed with `ConfirmPopup`).
- [ ] **Step 3: Verify** `npm run verify`; add topics, check percentages against hand count, empty subject shows "—".
- [ ] **Step 4: Commit** `git commit -am "feat(admin): syllabus page"`.

### Task 7: Teacher timetable and syllabus

**Files:**
- Create: `web/src/app/api/teacher/timetable/route.ts`, `web/src/app/api/teacher/syllabus-progress/route.ts` (POST `{topicId, coveredOn, note?}`, DELETE `?topicId=`)
- Modify: `web/src/lib/services/teacherApi.ts`, `teacherStore.tsx`
- Create: `web/src/components/teacher/TeacherTimetableView.tsx`, `TeacherSyllabusView.tsx`; pages under `web/src/app/(portal)/teacher/{timetable,syllabus}/page.tsx`
- Modify: `teacherShellConfig.tsx`, `TeacherOverview.tsx` (today's periods card)

**Interfaces:**
- Consumes: `teacherDay`, `TimetableGrid`, `completionPct`.
- Produces store: `markTopicCovered(topicId, date, note?)`, `unmarkTopic(topicId)`; teacher-only data (own class subjects).

- [ ] **Step 1: Routes** with `allowedRoles: ["teacher"]`; reject progress writes where `class_subjects.teacher_id !== profile.id` with 403 (Review Focus test: add a case to `qa:api` matrix).
- [ ] **Step 2: "My day"** list (period, class, subject, buttons to Attendance and Diary routes with class/subject query prefilled) plus week grid via `TimetableGrid`.
- [ ] **Step 3: Syllabus page**: checkbox per topic with date drawer; un-tick allowed for own ticks; add/edit/delete topics on own class subjects via the T4 syllabus route.
- [ ] **Step 4: Verify** `npm run verify`, `npm run qa:api`; as `sarah.ahmed@beacons.edu` tick a topic, reload (mock: session-only, Supabase mode: persists) and check the Admin completion % moves.
- [ ] **Step 5: Commit** `git commit -am "feat(teacher): timetable and syllabus progress"`.

### Task 8: Test topic picker

**Files:**
- Modify: `web/src/components/teacher/TeacherOverlays.tsx` (~line 759 validation, ~825 field), `web/src/components/admin/AdminOverlays.tsx` (~line 2041)

**Interfaces:**
- Consumes: topics for the selected class + subject from stores.
- Produces: unchanged `f.topics` string (titles joined with `", "`); no schema change.

- [ ] **Step 1:** When class and subject match a `class_subjects` row with topics, show a multi-select of topic titles that fills `f.topics`; keep the free-text field when none exist.
- [ ] **Step 2: Verify** `npm run verify`; create a test with picked topics, confirm it appears in test lists/parent view with the titles; create one with no syllabus, confirm free text still works.
- [ ] **Step 3: Commit** `git commit -am "feat: pick syllabus topics when scheduling a test"`.

### Task 9: Parent timetable and syllabus

**Files:**
- Create: `web/src/app/api/parent/timetable/route.ts`, `web/src/app/api/parent/syllabus/route.ts` (children resolved via `parent_students`, never from a client-sent class id)
- Modify: `web/src/lib/services/parentApi.ts`, `parentStore.tsx`
- Create: `web/src/components/parent/ParentTimetableView.tsx`, `ParentSyllabusView.tsx`; pages `web/src/app/(portal)/parent/{timetable,syllabus}/page.tsx`
- Modify: `parentShellConfig.tsx`

**Interfaces:**
- Consumes: `TimetableGrid` (read-only), `completionPct`; selected child from the existing child selector in `parentStore.tsx`.

- [ ] **Step 1: Routes** `allowedRoles: ["parent"]`; return only rows for classes of the parent's own children (Review Focus: add `qa:api` case with a second family expecting 0 rows).
- [ ] **Step 2: Views**: week grid for the selected child; syllabus with covered/pending toggle and "Covered by upcoming test" badge from matching titles in test topics text.
- [ ] **Step 3: Verify** `npm run verify`, `npm run qa:api`; as `imran.malik@family.pk` switch children, grid changes; layout audit for 390 width.
- [ ] **Step 4: Commit** `git commit -am "feat(parent): timetable and syllabus views"`.

### Task 10: Executive roll-up

**Files:**
- Create: `web/src/app/api/executive/syllabus-summary/route.ts` (per campus and class completion; read-only, `allowedRoles: ["group"]`)
- Modify: `web/src/lib/services/executiveApi.ts`, `executiveStore.tsx`, `ExecutiveOverview.tsx` (completion cards per campus), `ExecutiveFeatureGuard.tsx` if feature gating needs the new keys

**Interfaces:**
- Consumes: `completionPct`, `rollup`.

- [ ] **Step 1:** Route computes via the shared functions (campus % = `rollup` of class %s); mock returns seeded values.
- [ ] **Step 2:** Add a "Syllabus progress" card per campus on the overview (no new nav item).
- [ ] **Step 3: Verify** `npm run verify`; as `principal@beacons.edu` the card values equal the Admin page for the same campus.
- [ ] **Step 4: Commit** `git commit -am "feat(executive): syllabus completion roll-up"`.

### Task 11: QA, docs and handoff

**Files:**
- Modify: `web/scripts/qa-knowledge/*` smoke scripts for admin/teacher/parent (add the new routes to the route lists), `docs/modules/{school-admin,teacher,parent,executive-principal}.md`, `docs/KNOWN_ISSUES.md`, `docs/ARCHITECTURE.md` (tables, routes), `docs/progress/syllabus-timetable.md` (new handoff), `CLAUDE.md` if it lists modules, memory index entry.

- [ ] **Step 1:** Run, one role at a time as the QA rule requires: `npm run verify`, `node --test src/lib/services/schedule.test.ts`, smoke script for the role in scope, `npm run qa:layout` (incl. 1920) and open screenshots.
- [ ] **Step 2:** Test Supabase mode on the local DB (`npm run db:start`, `npm run dev:local`): clash trigger via the UI, RLS via two teacher logins and two parent families.
- [ ] **Step 3:** Update docs listed above; record the migration `202612240001` as pending on staging/prod (apply before the code ships; it is additive).
- [ ] **Step 4:** Do not deploy. Ask the user before any staging/prod step (release-flow rule).
- [ ] **Step 5: Commit** `git commit -am "docs: syllabus and timetable module knowledge"`.

---

## Self-review notes

- **Spec coverage:** data model/RLS/trigger (T1), clash and completion rules (T2), plan keys and nav (T3), class_subjects + Admin setup (T4), timetable (T5), syllabus (T6), teacher flow incl. "my day", shortcuts and topic authoring on own subjects (T4 route + T7 UI), test integration (T8), parent (T9), executive roll-up (T10), docs and QA (T11).
- **Types:** `Slot`, `ClassSubjectRef`, `Period` defined in T2 and used by name in T4–T9; row types in T3 match T1 columns.
- **No unit-test framework exists**, so verification is `node --test` for pure logic, a SQL check script for DB rules, `qa:api`/smoke/layout scripts, and `npm run verify`.
