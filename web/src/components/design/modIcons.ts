import type { FeatureKey } from "@/lib/types/domain";

/** Design MOD_IC (super-admin-locked.html). `students` stands in for the design's `portal` module. */
export const MOD_IC: Record<FeatureKey, string> = {
  fees: "receipt",
  attendance: "check",
  diary: "book",
  exams: "award",
  expenses: "briefcase",
  complaints: "message",
  students: "phone",
  campuses: "layers",
  siblings: "link",
  online: "video",
  testsched: "clip",
  testreports: "chart",
  ptm: "calendar",
  guides: "help",
  syllabus: "book",
  timetable: "calendar",
  assistant: "message",
};

/** Design MODULES[].aff — which roles/pages use each module. */
export const MOD_AFF: Record<FeatureKey, string> = {
  fees: "Accountant: all pages · Parent: Fees & Receipts",
  attendance: "Teacher: Daily Attendance · Parent: attendance summary",
  diary: "Teacher: Daily Diary & Notices · Parent: Daily Diary & Notices",
  exams: "Teacher: Exam Marks · Parent: Report Card",
  expenses: "Campus Admin: Expenses & Assets",
  complaints: "Campus Admin: Inbox · Teacher: Teacher Feedback · Parent: Complaints & Feedback",
  siblings: "Campus Admin: Sibling Links · student profiles",
  online: "Campus Admin: Online Classes · Teacher: Online Classes · Parent: Online Classes",
  testsched: "Campus Admin, Teacher and Parent: Tests And Exams",
  testreports: "Campus Admin: Test Reports",
  ptm: "Campus Admin: PTMs · Teacher: PTM Schedule · Parent: PTM Schedule",
  guides: "All school roles: How to Use",
  campuses: "CEO / Group Principal: All Campuses · Campus Selector",
  students: "Parent: all pages",
  syllabus: "Campus Admin: Syllabus · Teacher: Syllabus · Parent: Syllabus",
  timetable: "Campus Admin: Timetable · Teacher: Timetable · Parent: Timetable",
  assistant: "Chat button on every school portal",
};

/** Design affChips(m): unique role names before ":" in the aff string. */
export const affRoles = (aff: string) =>
  [...new Set(aff.split("·").map((s) => (s.includes(":") ? s.split(":")[0].trim() : null)).filter(Boolean))] as string[];
