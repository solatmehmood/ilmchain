import type { Role, School } from "@/lib/types/domain";
import { MOCK_CHALLANS, MOCK_SCHOOLS, MOCK_STUDENTS } from "@/lib/services/mockData";
import { ROLE_LABELS } from "@/lib/services/authService";
import { formatPKR } from "@/lib/utils/format";

export interface AssistantActionLink {
  label: string;
  href: string;
}

export interface AssistantReply {
  text: string;
  bullets?: string[];
  links?: AssistantActionLink[];
  blocked?: boolean;
}

export const ROLE_QUICK_PROMPTS: Record<Role, string[]> = {
  superadmin: [
    "Which schools need billing attention?",
    "Show platform MRR summary",
    "Where do I add a new school?",
  ],
  group: [
    "Compare all 3 campuses",
    "Show network fee collection",
    "Open parent complaints",
  ],
  admin: [
    "Show students with fee concessions",
    "Where do I set discount rules?",
    "Check December campus expenses",
  ],
  accountant: [
    "Show unpaid December fee vouchers",
    "Who are the overdue defaulters?",
    "How do I add Sports Week charges?",
  ],
  teacher: [
    "Show my assigned students",
    "List recent homework diary",
    "Check upcoming class tests",
  ],
  parent: [
    "What is Ayaan's fee balance due?",
    "Show today's homework",
    "Where is the Term 2 report card?",
  ],
};

function isOutOfScope(role: Role, q: string): string | null {
  if (role === "parent") {
    if (/(mrr|all schools|expenses|defaulters|staff salary|other student|all students|super admin)/i.test(q)) {
      return "As a Parent / Student, I can only access your own children's attendance, homework, tests, fees, and report cards.";
    }
  }
  if (role === "teacher") {
    if (/(mrr|all schools|challan|defaulter|fee voucher|expenses|super admin|deleted school)/i.test(q)) {
      return "As a Teacher, I only have access to your assigned classes, attendance, daily diary, online classes, tests, and exam marks — financial and platform data is restricted.";
    }
  }
  if (role === "accountant") {
    if (/(mrr|all schools|super admin|deleted school|delete school|exam marks|homework diary)/i.test(q)) {
      return "As an Accountant, I am scoped strictly to Campus 1 — DHA fee structures, challans, collections, and defaulters.";
    }
  }
  if (role === "admin") {
    if (/(super admin|deleted school|platform mrr|other school|campus 2|campus 3)/i.test(q)) {
      return "As School Admin for Campus 1 — DHA, I can only search and manage records inside your assigned campus.";
    }
  }
  if (role === "group") {
    if (/(super admin|platform mrr|deleted school|other school|northfield|cedarhill|riverside|alnoor)/i.test(q)) {
      return "As School Owner for Beaconwood Academy, I can only access your own school's 3 campuses.";
    }
  }
  return null;
}

export function resolveAssistantQuery(
  role: Role,
  rawQuery: string,
  activeSchool: School | null
): AssistantReply {
  const q = rawQuery.trim().toLowerCase();
  if (!q) {
    return {
      text: `Ask me anything within your ${ROLE_LABELS[role]} workspace.`,
    };
  }

  const boundaryReason = isOutOfScope(role, q);
  if (boundaryReason) {
    return {
      text: `Role Boundary Enforced: ${boundaryReason}`,
      blocked: true,
    };
  }

  // SUPER ADMIN
  if (role === "superadmin") {
    if (/(expir|grace|trial|attention|lock)/i.test(q)) {
      const watch = MOCK_SCHOOLS.filter((s) => s.status !== "Active");
      return {
        text: `Found ${watch.length} schools needing billing attention right now:`,
        bullets: watch.map(
          (s) =>
            `${s.name} (${s.plan}) — ${s.status === "Trial" ? "15-Day Trial" : s.status} · ${formatPKR(s.monthlyFeePKR)}/mo`
        ),
        links: [
          { label: "Open Schools & Billing", href: "/super-admin/schools" },
          { label: "Billing & Lockout Rules", href: "/super-admin/billing" },
        ],
      };
    }
    if (/(mrr|revenue|income|plan|growth)/i.test(q)) {
      const mrr = MOCK_SCHOOLS.reduce((a, s) => a + s.monthlyFeePKR, 0);
      return {
        text: `Current active directory run-rate is ${formatPKR(mrr)}/mo across ${MOCK_SCHOOLS.length} schools (December peak MRR: PKR 346,000).`,
        links: [
          { label: "Revenue & Growth", href: "/super-admin/revenue" },
          { label: "Plans & Pricing", href: "/super-admin/plans" },
        ],
      };
    }
    return {
      text: "You can onboard schools with a 15-Day Free Trial, manage plans, toggle features, or restore deleted schools directly from your Super Admin tools:",
      links: [
        { label: "Schools & Billing", href: "/super-admin/schools" },
        { label: "Feature Toggles", href: "/super-admin/features" },
        { label: "Deleted Schools", href: "/super-admin/deleted" },
      ],
    };
  }

  // EXECUTIVE PRINCIPAL
  if (role === "group") {
    if (/(campus|compare|branch|dha|clifton|pechs)/i.test(q)) {
      return {
        text: `Here is the latest snapshot across all 3 campuses of ${activeSchool?.name ?? "Beaconwood Academy"}:`,
        bullets: [
          "Campus 1 — DHA: 412 students · 94.6% attendance · PKR 5,620,000 collected",
          "Campus 2 — Clifton: 328 students · 91.8% attendance · PKR 4,310,000 collected",
          "Campus 3 — PECHS: 295 students · 93.2% attendance · PKR 3,980,000 collected",
        ],
        links: [{ label: "Open 3-Level Campus Selector", href: "/executive/campuses" }],
      };
    }
    if (/(fee|finance|collect|pkr|money)/i.test(q)) {
      return {
        text: "Network-wide December collection stands at PKR 13,910,000 out of PKR 15,525,000 billed (90% collected; PKR 1,615,000 pending).",
        links: [{ label: "Open Finance Summary", href: "/executive/finance" }],
      };
    }
    if (/(complaint|issue|feedback)/i.test(q)) {
      return {
        text: "There are 2 open/in-review items across your campuses (Gate 2 Dismissal Congestion at DHA and Science Lab Slot suggestion at Clifton).",
        links: [{ label: "Open Complaints & Feedback", href: "/executive/complaints" }],
      };
    }
    return {
      text: "Here are quick shortcuts for your School Owner workspace:",
      links: [
        { label: "Campus Selector", href: "/executive/campuses" },
        { label: "Staff Directory", href: "/executive/staff" },
        { label: "Notices & PTM", href: "/executive/notices" },
      ],
    };
  }

  // SCHOOL ADMIN
  if (role === "admin") {
    if (/(discount|concession|rule|sibling|teacher child|reference)/i.test(q)) {
      const discounted = MOCK_STUDENTS.filter((s) => s.discount !== "None");
      return {
        text: `Campus 1 — DHA has ${discounted.length} students with active concessions. You can configure Sibling, Teacher Child, Merit, Reference, and Custom caps in School Setup:`,
        bullets: discounted.map((s) => `${s.name} (${s.className}) — ${s.discount}`),
        links: [
          { label: "Discount & Concession Rules", href: "/admin/setup" },
          { label: "Students & Admissions", href: "/admin/students" },
        ],
      };
    }
    if (/(expense|asset|bill|spend)/i.test(q)) {
      return {
        text: "December Campus 1 — DHA operational expenses total PKR 126,500 (K-Electric PKR 84,500 + Sports Week Banners & Kits PKR 42,000).",
        links: [{ label: "Open Expenses & Assets", href: "/admin/expenses" }],
      };
    }
    if (/(attendance|absent|late|present)/i.test(q)) {
      return {
        text: "Campus 1 — DHA average attendance is 91.9% across 4 tracked roster students (1 Late today).",
        links: [{ label: "Open Attendance", href: "/admin/attendance" }],
      };
    }
    return {
      text: "Here are quick shortcuts for Campus 1 — DHA administration:",
      links: [
        { label: "Students & Admissions", href: "/admin/students" },
        { label: "School Setup & Discount Rules", href: "/admin/setup" },
        { label: "Complaints & Feedback", href: "/admin/complaints" },
      ],
    };
  }

  // ACCOUNTANT
  if (role === "accountant") {
    if (/(defaulter|overdue|late|remind)/i.test(q)) {
      const od = MOCK_CHALLANS.filter((c) => c.status === "Overdue");
      return {
        text: `Found ${od.length} overdue challan requiring follow-up:`,
        bullets: od.map((c) => {
          const st = MOCK_STUDENTS.find((s) => s.id === c.student_id);
          const tot = c.tuition + c.activity + c.computer - c.discountAmount + c.fine;
          return `${c.id} · ${st?.name ?? c.student_id} — Balance ${formatPKR(tot - c.paid)} (Due ${c.dueDate})`;
        }),
        links: [{ label: "Open Defaulters List", href: "/accountant/defaulters" }],
      };
    }
    if (/(sport|activity|event|charge|installment|custom)/i.test(q)) {
      return {
        text: "To add a monthly event charge like Sports Week across an entire class automatically, open Fees & Challans and click '+ Add Activity Charge'. For Custom Discounts or 2/3 Installments, open any voucher and click 'Customize Voucher'.",
        links: [{ label: "Open Fees & Challans", href: "/accountant/challans" }],
      };
    }
    if (/(unpaid|challan|voucher|fee|december|month)/i.test(q)) {
      const unpaid = MOCK_CHALLANS.filter((c) => c.status !== "Paid");
      return {
        text: `Here are the current unpaid/overdue fee vouchers for Campus 1 — DHA:`,
        bullets: unpaid.map((c) => {
          const st = MOCK_STUDENTS.find((s) => s.id === c.student_id);
          const tot = c.tuition + c.activity + c.computer - c.discountAmount + c.fine;
          return `${c.id} · ${st?.name ?? c.student_id} (${c.month}) — ${c.status} · Balance ${formatPKR(tot - c.paid)}`;
        }),
        links: [
          { label: "Open Fees & Challans", href: "/accountant/challans" },
          { label: "2-Level Class Fees", href: "/accountant/class-fees" },
        ],
      };
    }
    return {
      text: "Ask me about unpaid challans, overdue defaulters, Sports Week activity charges, or jump directly to:",
      links: [
        { label: "Fees & Challans", href: "/accountant/challans" },
        { label: "Collections & Receipts", href: "/accountant/collections" },
        { label: "Defaulters List", href: "/accountant/defaulters" },
      ],
    };
  }

  // TEACHER
  if (role === "teacher") {
    if (/(student|roster|ayaan|hoorain|zainab|zoya)/i.test(q)) {
      return {
        text: `You have ${MOCK_STUDENTS.length} students assigned across Class One-A and Nursery-A:`,
        bullets: MOCK_STUDENTS.map(
          (s) => `${s.name} (${s.className} · Roll #${s.roll}) — Attendance ${s.attendancePct}%`
        ),
        links: [{ label: "Open My Students", href: "/teacher/students" }],
      };
    }
    if (/(diary|homework)/i.test(q)) {
      return {
        text: "Recent homework published to your classes includes English (Workbook Page 42 — Nouns & Verbs) and Math (2-Digit Addition Practice).",
        links: [{ label: "Open Daily Diary", href: "/teacher/diary" }],
      };
    }
    if (/(test|exam|quiz|marks)/i.test(q)) {
      return {
        text: "Upcoming: Reading Comprehension Quiz (12 Dec 2026, Class One-A). Completed: Chapter 5 Addition Quiz (Avg 21.4/25).",
        links: [
          { label: "Test Schedule", href: "/teacher/tests" },
          { label: "Exam Marks", href: "/teacher/exams" },
        ],
      };
    }
    return {
      text: "Here are quick shortcuts for your Teacher workspace:",
      links: [
        { label: "Mark Attendance", href: "/teacher/attendance" },
        { label: "Daily Diary", href: "/teacher/diary" },
        { label: "Online Classes", href: "/teacher/online" },
      ],
    };
  }

  // PARENT / STUDENT
  if (/(fee|challan|voucher|balance|due|pay|pkr|sport)/i.test(q)) {
    return {
      text: "December 2026 Fee Summary for your children (includes Sports Week PKR 1,500 and Sibling 10% Concession):",
      bullets: [
        "Ayaan Malik (Class One-A): PKR 16,600 due by 10 Dec 2026",
        "Zoya Malik (Nursery-A): PKR 12,900 due by 10 Dec 2026",
      ],
      links: [{ label: "Open Fees & Challans (PDF)", href: "/parent/fees" }],
    };
  }
  if (/(homework|diary)/i.test(q)) {
    return {
      text: "Today's homework for Ayaan Malik (Class One-A): English Workbook Page 42 (Nouns & Verbs) and Math 2-Digit Addition (Q1–10). For Zoya Malik (Nursery-A): Phonics Letter Sounds M, N, O.",
      links: [{ label: "Open Daily Diary", href: "/parent/diary" }],
    };
  }
  if (/(report|grade|marks|result|exam)/i.test(q)) {
    return {
      text: "Ayaan Malik's Term 2 Overall Result is 87% (Grade A). Zoya Malik's Term 2 Overall Result is 93% (Grade A+).",
      links: [{ label: "Open Report Card (PDF)", href: "/parent/report-card" }],
    };
  }
  return {
    text: "I can help you check Ayaan & Zoya's attendance, daily homework, fees, or Term 2 report cards:",
    links: [
      { label: "Attendance", href: "/parent/attendance" },
      { label: "Daily Diary", href: "/parent/diary" },
      { label: "Fees & Challans", href: "/parent/fees" },
    ],
  };
}
