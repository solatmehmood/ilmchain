"use client";

import { usePathname, useRouter } from "next/navigation";
import { useTeacher } from "@/lib/services/teacherStore";
import { useTcView } from "@/components/teacher/tcUi";
import { Icon } from "@/components/design/Icon";

/** Route-level gate for modules the Super Admin switched OFF. The sidebar hides them; this stops deep links. */
const PAGE_FEATURE: Record<string, string> = {
  "/teacher/attendance": "attendance",
  "/teacher/diary": "diary",
  "/teacher/online": "online",
  "/teacher/timetable": "timetable",
  "/teacher/syllabus": "syllabus",
  "/teacher/tests": "testsched",
  "/teacher/promotion": "students",
  "/teacher/exams": "exams",
  "/teacher/feedback": "complaints",
  "/teacher/ptm": "ptm",
  "/teacher/guides": "guides",
};

const LABELS: Record<string, string> = {
  attendance: "Daily Attendance",
  diary: "Daily Diary And Notices",
  online: "Online Classes",
  timetable: "Timetable",
  syllabus: "Syllabus",
  testsched: "Tests And Exams",
  exams: "Exam Marks",
  complaints: "Feedback To School",
  ptm: "Parent Meetings",
  guides: "How To Use",
};

export function TeacherFeatureGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { feat } = useTcView();
  const { loadFailed } = useTeacher();
  const key = PAGE_FEATURE[(pathname ?? "").replace(/\/$/, "")];

  if (loadFailed && !(pathname ?? "").startsWith("/teacher/settings")) {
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

  if (!key || feat(key)) return <>{children}</>;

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
        <button type="button" className="btn btn-primary" onClick={() => router.push("/teacher")}>
          <Icon name="arrow" size={15} />
          Back To Overview
        </button>
      </div>
    </div>
  );
}
