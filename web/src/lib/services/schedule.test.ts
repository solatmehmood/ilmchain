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
