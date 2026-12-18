import { DEMO_SECTIONS } from "@/lib/services/demoRoster";
import type { ClassSubject, SyllabusTopic, TimetablePeriod, TimetableSlot, TopicProgress } from "@/lib/types/domain";
import type { ScheduleClass, ScheduleTeacher } from "@/lib/supabase/scheduleServer";
import type { PeriodTime } from "@/lib/services/schedule";

/** Mock-mode data for the timetable and syllabus (layout-only demo data for Beaconwood Academy). Classes reuse the roster's cls-N ids. */

export const SCHEDULE_TERM = "Term 2";
const slug = (name: string) => name.toLowerCase().replace(/^(ms|mr|dr)\.\s*/, "").replace(/[^a-z]+/g, "-").replace(/^-|-$/g, "");
/** The demo teacher login (Ms. Sarah Ahmed) is `usr-tc`; every other teacher gets a stable `tch-<name>` id. */
const teacherId = (name: string) => (name === "Ms. Sarah Ahmed" ? "usr-tc" : `tch-${slug(name)}`);

const SUBJECT_TEACHERS: Array<[string, string]> = [
  ["English", "Ms. Kiran Shahzad"],
  ["Mathematics", "Mr. Zeeshan Haider"],
  ["Science", "Ms. Uzma Rafiq"],
  ["Urdu", "Ms. Bushra Naz"],
];
const SEEDED_CLASSES = 4;

export const SEED_CLASSES: ScheduleClass[] = DEMO_SECTIONS.map(([grade, section], i) => ({ id: `cls-${i + 1}`, label: `${grade}-${section}`, campusId: "cmp-1" }));

export const SEED_TEACHERS: ScheduleTeacher[] = (() => {
  const names = new Set<string>(["Ms. Sarah Ahmed", ...SUBJECT_TEACHERS.map(([, t]) => t), ...DEMO_SECTIONS.map((s) => s[6])]);
  return [...names].map((name) => ({ id: teacherId(name), name }));
})();

export const SEED_PERIODS: TimetablePeriod[] = [
  ["P1", "08:00", "08:40", false], ["P2", "08:40", "09:20", false], ["P3", "09:20", "10:00", false],
  ["Break", "10:00", "10:30", true],
  ["P4", "10:30", "11:10", false], ["P5", "11:10", "11:50", false], ["P6", "11:50", "12:30", false],
].map(([label, start, end, isBreak], i) => ({ id: `per-${i + 1}`, position: i + 1, label: label as string, start: start as string, end: end as string, isBreak: isBreak as boolean }));

/** Class-wise timings (see docs/superpowers/specs/2026-12-18-class-timetable-times-design.md).
 *  Friday is shorter for every class (30 minute periods, as in the Punjab Friday notices); Nursery-A has 30 minute periods on
 *  other days too and no sixth period (early dismissal). Nursery times sit inside the default periods, so no teacher can overlap. */
const FRIDAY: Array<[string, string, string]> = [["per-1", "08:00", "08:30"], ["per-2", "08:30", "09:00"], ["per-3", "09:00", "09:30"], ["per-4", "09:30", "09:50"], ["per-5", "09:50", "10:20"], ["per-6", "10:20", "10:50"], ["per-7", "10:50", "11:20"]];
const NURSERY_ENDS: Record<string, string> = { "per-1": "08:30", "per-2": "09:10", "per-3": "09:50", "per-5": "11:00", "per-6": "11:40" };
const NURSERY = "cls-1";
export const SEED_PERIOD_TIMES: PeriodTime[] = [
  ...FRIDAY.map(([periodId, start, end]) => ({ id: `pt-fri-${periodId}`, periodId, classId: null, day: 5, start, end, skip: false })),
  ...SEED_PERIODS.filter((p) => !p.isBreak).map((p) => {
    const end = NURSERY_ENDS[p.id];
    return p.id === "per-7"
      ? { id: `pt-n-${p.id}`, periodId: p.id, classId: NURSERY, day: null, start: p.start, end: p.end, skip: true }
      : { id: `pt-n-${p.id}`, periodId: p.id, classId: NURSERY, day: null, start: p.start, end: end ?? p.end, skip: false };
  }),
  ...FRIDAY.filter(([id]) => id !== "per-7").map(([periodId, start, end]) => ({ id: `pt-nf-${periodId}`, periodId, classId: NURSERY, day: 5, start, end, skip: false })),
];

export const SEED_CLASS_SUBJECTS: ClassSubject[] = SEED_CLASSES.slice(0, SEEDED_CLASSES).flatMap((c, ci) =>
  SUBJECT_TEACHERS.map(([subject, teacher], si) => {
    // Prep-A and Class One-A are Ms. Sarah Ahmed's classes: she teaches them English.
    const name = subject === "English" && (ci === 1 || ci === 2) ? "Ms. Sarah Ahmed" : teacher;
    return { id: `cs-${ci + 1}-${si + 1}`, classId: c.id, subject, teacherId: teacherId(name), teacherName: name };
  })
);

/** Latin-square fill, Mon–Fri over the six teaching periods: no teacher is ever in two classes at once. */
export const SEED_SLOTS: TimetableSlot[] = (() => {
  const teaching = SEED_PERIODS.filter((p) => !p.isBreak);
  const out: TimetableSlot[] = [];
  for (let ci = 0; ci < SEEDED_CLASSES; ci++) {
    for (let day = 1; day <= 5; day++) {
      teaching.forEach((p, k) => {
        if (SEED_PERIOD_TIMES.some((t) => t.skip && t.periodId === p.id && t.classId === SEED_CLASSES[ci].id)) return; // switched off for this class
        const si = (ci + day + k) % SUBJECT_TEACHERS.length;
        out.push({ id: `slot-${ci + 1}-${day}-${p.id}`, classId: SEED_CLASSES[ci].id, day, periodId: p.id, classSubjectId: `cs-${ci + 1}-${si + 1}` });
      });
    }
  }
  return out;
})();

const UNITS: Record<string, string[][]> = {
  English: [["Unit 1 · Reading", "Short stories", "Comprehension passages", "Vocabulary building"], ["Unit 2 · Writing", "Paragraph writing", "Letter writing", "Grammar: tenses"]],
  Mathematics: [["Unit 1 · Numbers", "Place value", "Addition and subtraction", "Multiplication tables"], ["Unit 2 · Shapes", "2D shapes", "Measurement", "Word problems"]],
  Science: [["Unit 1 · Living things", "Plants and animals", "Habitats", "Food chains"], ["Unit 2 · Matter", "Solids, liquids, gases", "Water cycle", "Simple experiments"]],
  Urdu: [["Unit 1 · Parhna", "Nazm", "Kahani", "Alfaaz"], ["Unit 2 · Likhna", "Jumla sazi", "Khat", "Qawaid"]],
};

export const SEED_TOPICS: SyllabusTopic[] = SEED_CLASS_SUBJECTS.flatMap((cs) =>
  UNITS[cs.subject].flatMap((unit, ui) =>
    unit.slice(1).map((title, ti) => ({ id: `top-${cs.id}-${ui}${ti}`, classSubjectId: cs.id, term: SCHEDULE_TERM, unit: unit[0], title, position: ui * 3 + ti + 1 }))
  )
);

/** Roughly half of each subject is already covered (a different amount per class so roll-ups differ). */
export const SEED_PROGRESS: TopicProgress[] = SEED_TOPICS.filter((t) => {
  const [, ci] = /^cs-(\d+)-/.exec(t.classSubjectId) ?? [];
  const covered = 2 + (Number(ci) % 3) * 1;
  return t.position <= covered;
}).map((t) => ({ topicId: t.id, coveredOn: "2026-12-04", coveredBy: "usr-tc" }));
