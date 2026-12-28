"use client";

import { usePathname, useRouter } from "next/navigation";
import { usePcView } from "@/components/parent/pcUi";
import { Icon } from "@/components/design/Icon";
import { useParent } from "@/lib/services/parentStore";

/** Route-level gate for modules the Super Admin switched OFF. The sidebar hides them; this stops deep links. */
const PAGE_FEATURE: Record<string, string> = {
  "/parent/fees": "fees",
  "/parent/diary": "diary",
  "/parent/online": "online",
  "/parent/timetable": "timetable",
  "/parent/syllabus": "syllabus",
  "/parent/tests": "testsched",
  "/parent/report-card": "exams",
  "/parent/remarks": "complaints",
  "/parent/complaints": "complaints",
  "/parent/ptm": "ptm",
  "/parent/guides": "guides",
};

const LABELS: Record<string, string> = {
  portal: "Parent Portal",
  fees: "Fees And Receipts",
  diary: "Daily Diary And Notices",
  online: "Online Classes",
  timetable: "Timetable",
  syllabus: "Syllabus",
  testsched: "Tests And Exams",
  exams: "Report Card",
  complaints: "Complaints And Feedback",
  ptm: "Parent Meetings",
  guides: "How To Use",
};

export function ParentFeatureGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { feat } = usePcView();
  const { loading, loadFailed } = useParent();
  const norm = (pathname ?? "").replace(/\/$/, "");

  // Database mode: placeholders instead of zeros / "No meetings here" while the first load runs.
  if (loading && norm !== "/parent/settings") {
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

  if (loadFailed && norm !== "/parent/settings") {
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

  if (norm !== "/parent/settings" && !feat("portal")) {
    return (
      <div className="card" data-feature-off="portal">
        <div className="card-body" style={{ padding: "44px 24px", textAlign: "center" }}>
          <span className="h-ic t-navy" style={{ margin: "0 auto 14px" }}>
            <Icon name="lock" size={18} />
          </span>
          <h3 style={{ marginBottom: 6 }}>Parent Portal Is Turned Off</h3>
          <p className="sm muted" style={{ maxWidth: 460, margin: "0 auto 18px" }}>
            The Parent Portal is currently disabled for your school. Contact your school administration for assistance.
          </p>
        </div>
      </div>
    );
  }

  const key = PAGE_FEATURE[norm];
  if (!key || feat(key)) return <>{children}</>;

  return (
    <div className="card" data-feature-off={key}>
      <div className="card-body" style={{ padding: "44px 24px", textAlign: "center" }}>
        <span className="h-ic t-navy" style={{ margin: "0 auto 14px" }}>
          <Icon name="lock" size={18} />
        </span>
        <h3 style={{ marginBottom: 6 }}>{LABELS[key] ?? "This module"} Is Turned Off</h3>
        <p className="sm muted" style={{ maxWidth: 460, margin: "0 auto 18px" }}>
          This module is disabled for your school. Ask your school administration to enable it under Feature Toggles.
        </p>
        <button type="button" className="btn btn-primary" onClick={() => router.push("/parent")}>
          <Icon name="arrow" size={15} />
          Back To Overview
        </button>
      </div>
    </div>
  );
}
