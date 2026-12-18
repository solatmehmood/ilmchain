import test from "node:test";
import assert from "node:assert/strict";
import {
  findSlotError,
  completionPct,
  rollup,
  teacherDay,
  type Slot,
  type ClassSubjectRef,
  type Period,
  type PeriodTime,
  effectiveTime,
  timesOverlap,
  classDay,
  findTimesError,
} from "./schedule.ts";

const periods: Period[] = [
  { id: "p1", position: 1, start: "08:00", end: "08:40", isBreak: false },
  { id: "pb", position: 2, start: "08:40", end: "09:00", isBreak: true },
  { id: "p3", position: 3, start: "09:00", end: "09:40", isBreak: false },
];
const subjects: ClassSubjectRef[] = [
  { id: "cs1", classId: "c1", subject: "Maths", teacherId: "t1" },
  { id: "cs2", classId: "c2", subject: "Maths", teacherId: "t1" },
  { id: "cs3", classId: "c2", subject: "Urdu", teacherId: "t2" },
  { id: "cs4", classId: "c1", subject: "Urdu", teacherId: null },
  { id: "cs5", classId: "c2", subject: "Art", teacherId: null },
];
const existing: Slot[] = [{ classId: "c1", day: 1, periodId: "p1", classSubjectId: "cs1" }];

test("teacher in two classes same period is a clash", () => {
  const c: Slot = { classId: "c2", day: 1, periodId: "p1", classSubjectId: "cs2" };
  assert.equal(findSlotError(existing, c, subjects, periods), "teacher_clash");
});
test("break period is rejected", () => {
  const c: Slot = { classId: "c2", day: 2, periodId: "pb", classSubjectId: "cs3" };
  assert.equal(findSlotError(existing, c, subjects, periods), "break_period");
});
test("subject of another class is rejected", () => {
  const c: Slot = { classId: "c1", day: 2, periodId: "p1", classSubjectId: "cs3" };
  assert.equal(findSlotError(existing, c, subjects, periods), "class_mismatch");
});
test("same class day period is a duplicate", () => {
  const c: Slot = { classId: "c1", day: 1, periodId: "p1", classSubjectId: "cs4" };
  assert.equal(findSlotError(existing, c, subjects, periods), "duplicate");
});
test("unassigned teacher never clashes", () => {
  const other: Slot[] = [{ classId: "c2", day: 2, periodId: "p1", classSubjectId: "cs5" }];
  const c: Slot = { classId: "c1", day: 2, periodId: "p1", classSubjectId: "cs4" };
  assert.equal(findSlotError(other, c, subjects, periods), null);
});
test("valid candidate returns null", () => {
  const c: Slot = { classId: "c2", day: 1, periodId: "p3", classSubjectId: "cs2" };
  assert.equal(findSlotError(existing, c, subjects, periods), null);
});
test("completionPct", () => {
  assert.equal(completionPct(0, 0), null);
  assert.equal(completionPct(4, 1), 25);
  assert.equal(completionPct(3, 1), 33);
  assert.equal(completionPct(3, 3), 100);
});
test("rollup ignores nulls", () => {
  assert.equal(rollup([50, null, 100]), 75);
  assert.equal(rollup([null]), null);
  assert.equal(rollup([]), null);
});
test("teacherDay returns only that teacher's slots in period order", () => {
  const slots: Slot[] = [
    { classId: "c2", day: 1, periodId: "p3", classSubjectId: "cs2" },
    { classId: "c1", day: 1, periodId: "p1", classSubjectId: "cs1" },
    { classId: "c2", day: 1, periodId: "p1", classSubjectId: "cs3" },
    { classId: "c1", day: 2, periodId: "p1", classSubjectId: "cs1" },
  ];
  const out = teacherDay(slots, subjects, periods, "t1", 1);
  assert.deepEqual(out.map((s) => s.periodId), ["p1", "p3"]);
});

test("re-saving the same subject in the same cell is not a duplicate (editing a cell)", () => {
  const c: Slot = { classId: "c1", day: 1, periodId: "p1", classSubjectId: "cs1" };
  assert.equal(findSlotError(existing, c, subjects, periods), null);
});
test("unknown period or subject is a class_mismatch, never a crash", () => {
  assert.equal(findSlotError(existing, { classId: "c1", day: 1, periodId: "nope", classSubjectId: "cs1" }, subjects, periods), "class_mismatch");
  assert.equal(findSlotError(existing, { classId: "c1", day: 1, periodId: "p1", classSubjectId: "nope" }, subjects, periods), "class_mismatch");
});
test("same teacher on another day or another period is fine", () => {
  assert.equal(findSlotError(existing, { classId: "c2", day: 2, periodId: "p1", classSubjectId: "cs2" }, subjects, periods), null);
  assert.equal(findSlotError(existing, { classId: "c2", day: 1, periodId: "p3", classSubjectId: "cs2" }, subjects, periods), null);
});
test("completionPct rounds half up and handles full and zero coverage", () => {
  assert.equal(completionPct(8, 1), 13);
  assert.equal(completionPct(5, 0), 0);
  assert.equal(completionPct(1, 1), 100);
});
test("rollup rounds and ignores nulls but keeps zeros", () => {
  assert.equal(rollup([0, 100, null]), 50);
  assert.equal(rollup([33, 34]), 34);
});
test("teacherDay on a day with no classes is empty and does not mutate input", () => {
  const slots: Slot[] = [{ classId: "c1", day: 2, periodId: "p3", classSubjectId: "cs1" }, { classId: "c1", day: 2, periodId: "p1", classSubjectId: "cs1" }];
  const copy = JSON.stringify(slots);
  assert.deepEqual(teacherDay(slots, subjects, periods, "t1", 3), []);
  teacherDay(slots, subjects, periods, "t1", 2);
  assert.equal(JSON.stringify(slots), copy);
});

/* ---------- class-wise timings ---------- */
const T = (o: Partial<PeriodTime> & { periodId: string }): PeriodTime => ({ classId: null, day: null, start: "08:00", end: "08:40", skip: false, ...o });

test("effectiveTime: default, then day, then class, then class+day (most specific wins)", () => {
  const p = periods[0];
  assert.deepEqual(effectiveTime(p, [], "c1", 1), { start: "08:00", end: "08:40", skip: false, source: "default" });
  const fri = T({ periodId: "p1", day: 5, start: "08:00", end: "08:30" });
  assert.equal(effectiveTime(p, [fri], "c1", 5).end, "08:30");
  assert.equal(effectiveTime(p, [fri], "c1", 4).end, "08:40", "other weekdays keep the default");
  const cls = T({ periodId: "p1", classId: "c1", start: "08:10", end: "08:45" });
  assert.equal(effectiveTime(p, [fri, cls], "c1", 5).source, "class", "a class override beats a day override");
  const both = T({ periodId: "p1", classId: "c1", day: 5, start: "08:15", end: "08:35" });
  assert.deepEqual(effectiveTime(p, [fri, cls, both], "c1", 5), { start: "08:15", end: "08:35", skip: false, source: "class-day" });
  assert.equal(effectiveTime(p, [fri, cls, both], "c2", 5).source, "day", "another class is unaffected by c1's overrides");
});

test("timesOverlap treats touching ranges as not overlapping", () => {
  assert.equal(timesOverlap({ start: "08:00", end: "08:40" }, { start: "08:40", end: "09:20" }), false);
  assert.equal(timesOverlap({ start: "08:00", end: "08:40" }, { start: "08:39", end: "09:20" }), true);
});

test("same teacher in two classes at different real times is fine, overlapping real times clash", () => {
  const c: Slot = { classId: "c2", day: 1, periodId: "p1", classSubjectId: "cs2" };
  const later = [T({ periodId: "p1", classId: "c2", start: "08:40", end: "09:20" })];
  assert.equal(findSlotError(existing, c, subjects, periods, later), null);
  const overlapping = [T({ periodId: "p1", classId: "c2", start: "08:30", end: "09:10" })];
  assert.equal(findSlotError(existing, c, subjects, periods, overlapping), "teacher_clash");
});

test("a different period number can still clash when the real times overlap", () => {
  // c2's period 3 is moved to 08:10-08:50, which overlaps c1's period 1 (08:00-08:40) taught by the same teacher.
  const c: Slot = { classId: "c2", day: 1, periodId: "p3", classSubjectId: "cs2" };
  assert.equal(findSlotError(existing, c, subjects, periods, [T({ periodId: "p3", classId: "c2", start: "08:10", end: "08:50" })]), "teacher_clash");
});

test("a period switched off for a class/day cannot take a lesson and does not count as a clash", () => {
  const off = [T({ periodId: "p1", classId: "c2", day: 1, skip: true })];
  const c: Slot = { classId: "c2", day: 1, periodId: "p1", classSubjectId: "cs2" };
  assert.equal(findSlotError(existing, c, subjects, periods, off), "period_off");
  const ex: Slot[] = [{ classId: "c1", day: 1, periodId: "p1", classSubjectId: "cs1" }];
  const c1off = [T({ periodId: "p1", classId: "c1", day: 1, skip: true })];
  assert.equal(findSlotError(ex, { classId: "c2", day: 1, periodId: "p1", classSubjectId: "cs2" }, subjects, periods, c1off), null);
});

test("classDay lists the class's periods in order with their own times and source", () => {
  const rows = classDay(periods, [T({ periodId: "p3", classId: "c1", day: 5, start: "09:00", end: "09:30" })], "c1", 5);
  assert.deepEqual(rows.map((r) => [r.period.id, r.start, r.end, r.source]), [["p1", "08:00", "08:40", "default"], ["pb", "08:40", "09:00", "default"], ["p3", "09:00", "09:30", "class-day"]]);
});

test("findTimesError: overlapping periods of one class, clashes and orphaned lessons are all caught", () => {
  const cs = ["c1", "c2"];
  assert.equal(findTimesError(periods, [], cs, existing, subjects), null);
  // p3 of c1 starts before p1 ends
  assert.equal(findTimesError(periods, [T({ periodId: "p3", classId: "c1", start: "08:30", end: "09:10" })], cs, [], subjects), "period_overlap");
  // moving c2's p1 over c1's p1 while the same teacher teaches both
  const both: Slot[] = [...existing, { classId: "c2", day: 1, periodId: "p1", classSubjectId: "cs2" }];
  assert.equal(findTimesError(periods, [T({ periodId: "p1", classId: "c2", start: "08:00", end: "08:40" })], cs, existing, subjects), null);
  assert.equal(findTimesError(periods, [T({ periodId: "p1", classId: "c2", start: "08:00", end: "08:40" }), T({ periodId: "p1", classId: "c1", start: "08:00", end: "08:40" })], cs, both, subjects), "teacher_clash");
  // switching off a period that still holds a lesson
  assert.equal(findTimesError(periods, [T({ periodId: "p1", classId: "c1", day: 1, skip: true })], cs, existing, subjects), "period_off");
});
