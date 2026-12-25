import type { School } from "@/lib/types/domain";

/** Enrolled students (rows in the school's student list). */
export const enrolledOf = (s: School): number => s.studentsCount ?? s.campuses.reduce((a, c) => a + c.studentsCount, 0);
