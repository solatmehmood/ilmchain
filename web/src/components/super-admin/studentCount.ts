import type { School } from "@/lib/types/domain";

/** Enrolled students (rows in the school's student list). */
export const enrolledOf = (s: School): number => s.studentsCount ?? s.campuses.reduce((a, c) => a + c.studentsCount, 0);

/** What Super Admin shows for a school: enrolled students, or the typed approximation while none are enrolled. */
export function studentsShown(s: School): { n: number; approx: boolean } {
  const enrolled = enrolledOf(s);
  if (enrolled > 0 || s.expectedStudents == null) return { n: enrolled, approx: false };
  return { n: s.expectedStudents, approx: true };
}
