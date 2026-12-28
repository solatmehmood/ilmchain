/** Teacher's note about one student, read by that child's parents. */
export const SF_TYPES = ["Needs Improvement", "Appreciation"] as const;
export const SF_AREAS = ["Studies", "Homework", "Behaviour", "Attendance", "Other"] as const;
export const SF_MAX = 1000;
export interface StudentFeedback { id: string; studentId: string; student: string; className: string; type: string; area: string; note: string; teacher: string; date: string }
