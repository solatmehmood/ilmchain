"use client";

import { usePathname, useRouter } from "next/navigation";
import { useAdmin } from "@/lib/services/adminStore";
import { useAdminView } from "@/components/admin/adminUi";
import { Icon } from "@/components/design/Icon";

/** Route-level gate for modules the Super Admin switched OFF. The sidebar hides them; this stops deep links. */
const PAGE_FEATURE: Record<string, string> = {
  "/admin/students": "students",
  "/admin/siblings": "siblings",
  "/admin/promotion": "students",
  "/admin/alumni": "students",
  "/admin/online": "online",
  "/admin/timetable": "timetable",
  "/admin/syllabus": "syllabus",
  "/admin/test-schedule": "testsched",
  "/admin/exams": "exams",
  "/admin/ptm": "ptm",
  "/admin/expenses": "expenses",
  "/admin/complaints": "complaints",
  "/admin/guides": "guides",
  "/admin/attendance": "attendance",
};

const LABELS: Record<string, string> = {
  students: "Students And Admissions",
  siblings: "Sibling Links",
  online: "Online Classes",
  timetable: "Timetable",
  syllabus: "Syllabus",
  testsched: "Tests And Exams",
  testreports: "Test Reports",
  exams: "Exams And Results",
  ptm: "Parent Meetings",
  expenses: "Expenses And Assets",
  complaints: "Complaints And Feedback",
  guides: "How To Use",
  attendance: "Daily Attendance",
};

export function AdminFeatureGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { feat } = useAdminView();
  const { dataStatus, students, classes } = useAdmin();
  const key = PAGE_FEATURE[(pathname ?? "").replace(/\/$/, "")];

  // Database mode: no zero figures while the first load runs, or after it failed and nothing arrived.
  if (!(pathname ?? "").startsWith("/admin/settings") && students.length === 0 && classes.length === 0) {
    if (dataStatus === "loading") {
      return (
        <div className="card" aria-busy="true" aria-label="Loading">
          <div className="card-body">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="sk-line" style={{ width: `${95 - i * 12}%` }} />
            ))}
          </div>
        </div>
      );
    }
    if (dataStatus === "error") {
      return (
        <div className="card" data-loading="error" role="status">
          <div className="card-body" style={{ padding: "44px 24px", textAlign: "center" }}>
            <h3 style={{ marginBottom: 6 }}>Could Not Load Your Data</h3>
            <p className="sm muted" style={{ maxWidth: 460, margin: "0 auto 18px" }}>Check your connection and try again.</p>
            <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
              Try Again
            </button>
          </div>
        </div>
      );
    }
  }

  // Results serves both tests and exams.
  if (!key || feat(key) || (key === "exams" && feat("testreports"))) return <>{children}</>;

  return (
    <div className="card" data-feature-off={key}>
      <div className="card-body" style={{ padding: "44px 24px", textAlign: "center" }}>
        <span className="h-ic t-navy" style={{ margin: "0 auto 14px" }}>
          <Icon name="lock" size={18} />
        </span>
        <h3 style={{ marginBottom: 6 }}>{LABELS[key] ?? "This module"} Is Turned Off</h3>
        <p className="sm muted" style={{ maxWidth: 460, margin: "0 auto 18px" }}>
          This module is disabled for your school. Ask the Super Admin to switch it on under Feature Toggles for this
          campus.
        </p>
        <button type="button" className="btn btn-primary" onClick={() => router.push("/admin")}>
          <Icon name="arrow" size={15} />
          Back To Overview
        </button>
      </div>
    </div>
  );
}
