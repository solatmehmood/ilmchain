// Demo data for mock mode: Campus 1 — DHA at realistic size (412 students, 14 sections, 34 staff).
// Deterministic (no Math.random / Date.now) so server and client render the same.
import { MOCK_CHALLANS, MOCK_STUDENTS } from "@/lib/services/mockData";
import type { FeeChallan, Student } from "@/lib/types/domain";

/** [grade, section, size, tuition, activity, computer, teacher, room] */
export const DEMO_SECTIONS: Array<[string, string, number, number, number, number, string, string]> = [
  ["Nursery", "A", 25, 1500, 0, 0, "Ms. Sana Tariq", "Room 101"],
  ["Prep", "A", 28, 1500, 0, 0, "Ms. Sarah Ahmed", "Room 102"],
  ["Class One", "A", 31, 1500, 0, 0, "Ms. Sarah Ahmed", "Room 104"],
  ["Class Two", "A", 30, 1500, 0, 0, "Mr. Kamran Ali", "Room 201"],
  ["Nursery", "B", 24, 1500, 0, 0, "Ms. Mehwish Anwar", "Room 103"],
  ["Prep", "B", 27, 1500, 0, 0, "Ms. Rida Fatima", "Room 105"],
  ["Class One", "B", 30, 1500, 0, 0, "Ms. Amna Siddiqui", "Room 106"],
  ["Class Two", "B", 31, 1500, 0, 0, "Ms. Fiza Khalid", "Room 202"],
  ["Class Three", "A", 32, 1500, 0, 0, "Mr. Usman Qureshi", "Room 203"],
  ["Class Three", "B", 31, 1500, 0, 0, "Ms. Nida Hassan", "Room 204"],
  ["Class Four", "A", 32, 1500, 0, 0, "Mr. Faisal Mehmood", "Room 301"],
  ["Class Four", "B", 30, 1500, 0, 0, "Ms. Hira Aslam", "Room 302"],
  ["Class Five", "A", 31, 1500, 0, 0, "Mr. Adnan Sheikh", "Room 303"],
  ["Class Five", "B", 30, 1500, 0, 0, "Ms. Saba Javed", "Room 304"],
];

const FIRST = ["Ahmed", "Fatima", "Ali", "Aisha", "Hamza", "Maryam", "Bilal", "Hania", "Daniyal", "Eman", "Faizan", "Iqra", "Hassan", "Mahnoor", "Ibrahim", "Minal", "Saad", "Noor", "Rayyan", "Anaya", "Shayan", "Areeba", "Talha", "Zara", "Umer", "Laiba", "Zain", "Sana", "Arham", "Manahil", "Musa"];
const LAST = ["Khan", "Ahmed", "Siddiqui", "Qureshi", "Sheikh", "Hussain", "Ansari", "Baig", "Chaudhry", "Farooqi", "Javed", "Memon", "Mirza", "Nadeem", "Rizvi", "Shah", "Abbasi", "Zaidi", "Butt"];
const FATHER = ["Asif", "Naveed", "Kashif", "Shahid", "Adnan", "Faisal", "Imtiaz", "Junaid", "Nasir", "Rashid", "Sajid", "Waqar", "Yasir", "Amjad", "Babar", "Ejaz", "Ghulam", "Haroon", "Irfan", "Khurram", "Mansoor", "Qaiser", "Shakeel", "Tanveer", "Zubair"];
const GIRLS = new Set(["Fatima", "Aisha", "Maryam", "Hania", "Eman", "Iqra", "Mahnoor", "Minal", "Noor", "Anaya", "Areeba", "Zara", "Laiba", "Sana", "Manahil"]);
/** Gender by student id (the domain Student has none; School Admin shows it). */
export const DEMO_GENDER: Record<string, "Male" | "Female"> = { "ST-2601": "Male", "ST-2602": "Female", "ST-2603": "Female", "ST-2604": "Female" };

const extraStudents: Student[] = [];
const extraChallans: FeeChallan[] = [];
/** Paid demo challans, for receipt history. */
export const DEMO_RECEIPTS: Array<{ challan_id: string; student_id: string; date: string; amount: number; method: "Cash" | "Bank Transfer" | "Online (1Link)" }> = [];

let n = 0;
let c = 0;
for (const [grade, section, size, tuition, activity, computer] of DEMO_SECTIONS) {
  const className = `${grade}-${section}`;
  const existing = MOCK_STUDENTS.filter((s) => s.className === className).length;
  for (let roll = existing + 1; roll <= size; roll++) {
    const id = `ST-${2605 + n}`;
    const last = LAST[n % LAST.length];
    const first = FIRST[(n * 3 + 1) % FIRST.length];
    DEMO_GENDER[id] = GIRLS.has(first) ? "Female" : "Male";
    const discount = n % 11 === 4 ? "Sibling 10%" : n % 29 === 9 ? "Merit 15%" : "None";
    const pct = discount === "None" ? 0 : discount.startsWith("Sibling") ? 10 : 15;
    extraStudents.push({
      id,
      school_id: "sch-1",
      campus_id: "cmp-1",
      session_id: "ses-2026-27",
      roll,
      name: `${first} ${last}`,
      className,
      guardianName: `${FATHER[Math.floor(n / LAST.length) % FATHER.length]} ${last}`,
      guardianPhone: `+92 3${(n % 4) * 10 + 1} ${String(200 + ((n * 37) % 790))} ${String(1000 + ((n * 911) % 9000))}`,
      discount,
      attendancePct: n % 17 === 6 ? 78 + (n % 6) : 88 + ((n * 13) % 120) / 10,
    });
    const discountAmount = Math.round((tuition * pct) / 100);
    const total = tuition + activity + computer - discountAmount;
    for (const month of ["2026-11", "2026-12"]) {
      const dec = month === "2026-12";
      const k = n % 25;
      const overdue = dec && k === 7;
      const paid = !dec ? total : overdue || k === 3 ? 0 : k === 11 ? Math.round(total / 1000) * 500 : total;
      const cid = `CH-${dec ? "2612" : "2611"}-${String(10 + c++).padStart(3, "0")}`;
      extraChallans.push({
        id: cid,
        school_id: "sch-1",
        campus_id: "cmp-1",
        session_id: "ses-2026-27",
        student_id: id,
        month,
        dueDate: overdue ? "2026-12-05" : `${month}-10`,
        tuition,
        activity,
        computer,
        discountAmount,
        fine: overdue ? 100 : 0,
        paid,
        status: paid >= total ? "Paid" : paid > 0 ? "Partial" : overdue ? "Overdue" : "Unpaid",
      });
      if (paid > 0) {
        const day = 1 + ((n * 3) % 8);
        DEMO_RECEIPTS.push({
          challan_id: cid,
          student_id: id,
          date: `${month}-0${day}`,
          amount: paid,
          method: n % 3 === 0 ? "Cash" : n % 3 === 1 ? "Bank Transfer" : "Online (1Link)",
        });
      }
    }
    n++;
  }
}

export const DEMO_STUDENTS: Student[] = [...MOCK_STUDENTS, ...extraStudents];
// Dec challans of ST-2603 / ST-2604 (the Accountant store already seeds these two itself), so School Admin totals match.
const base = { school_id: "sch-1", campus_id: "cmp-1", session_id: "ses-2026-27", month: "2026-12", dueDate: "2026-12-10", fine: 0, activity: 0 };
export const DEMO_CHALLANS: FeeChallan[] = [
  ...MOCK_CHALLANS,
  { ...base, id: "CH-2612-03", student_id: "ST-2603", tuition: 1500, computer: 0, discountAmount: 225, paid: 1275, status: "Paid" },
  { ...base, id: "CH-2612-04", student_id: "ST-2604", tuition: 1500, computer: 0, discountAmount: 150, paid: 0, status: "Unpaid" },
  ...extraChallans,
];
export const DEMO_EXTRA_STUDENTS = extraStudents;
export const DEMO_EXTRA_CHALLANS = extraChallans;
