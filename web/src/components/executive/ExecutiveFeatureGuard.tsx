"use client";

import { usePathname, useRouter } from "next/navigation";
import { useExecutive, useGpCampuses } from "@/lib/services/executiveStore";
import { Icon } from "@/components/design/Icon";
import { useAuth } from "@/components/auth/AuthProvider";

/** Route-level gate for modules the Super Admin switched OFF. The sidebar hides them; this stops deep links. */
const PAGE_FEATURE: Record<string, string> = {
  "/owner/campuses": "campuses",
  "/owner/staff": "campuses",
  "/owner/students": "students",
  "/owner/results": "campuses",
  "/owner/finance": "campuses",
  "/owner/ops": "campuses",
  "/owner/complaints": "complaints",
  "/owner/notices": "campuses",
  "/owner/alumni": "campuses",
  "/owner/guides": "guides",
};

/** Pages whose figures come from the live counts: they wait for the data instead of showing zeros. */
const STATS_PAGES = new Set(["/owner", "/owner/campuses", "/owner/finance", "/owner/ops", "/owner/staff", "/owner/students", "/owner/results"]);

const LABELS: Record<string, string> = {
  campuses: "Multi-Campus Oversight",
  complaints: "Complaints And Feedback",
  guides: "How To Use",
};

export function ExecutiveFeatureGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { sfeat } = useGpCampuses();
  const { statsStatus, reloadStats } = useExecutive();
  const { activeSchool } = useAuth();
  const key = PAGE_FEATURE[(pathname ?? "").replace(/\/$/, "")];

  // After a refresh the school (and its feature switches) arrives a moment later; until then no switch is known to be off.
  if (!activeSchool) return <div className="empty-row">Loading…</div>;
  if (!key || sfeat(key)) {
    const path = (pathname ?? "").replace(/\/$/, "") || "/owner";
    if (!STATS_PAGES.has(path) || statsStatus === "ready") return <>{children}</>;
    if (statsStatus === "loading") {
      return (
        <div className="card gp-skel" aria-busy="true" aria-label="Loading figures">
          <div className="card-body">
            <span className="gp-skel-bar" style={{ width: "34%" }} />
            <span className="gp-skel-bar" style={{ width: "100%" }} />
            <span className="gp-skel-bar" style={{ width: "86%" }} />
            <span className="gp-skel-bar" style={{ width: "62%" }} />
          </div>
        </div>
      );
    }
    return (
      <div className="card" data-stats-error="1">
        <div className="card-body" style={{ padding: "44px 24px", textAlign: "center" }}>
          <span className="h-ic t-red" style={{ margin: "0 auto 14px" }}>
            <Icon name="alert" size={18} />
          </span>
          <h3 style={{ marginBottom: 6 }}>Could Not Load The Figures</h3>
          <p className="sm muted" style={{ maxWidth: 460, margin: "0 auto 18px" }}>
            Some school figures could not be counted right now. Nothing is shown rather than a wrong number. Try again in a moment.
          </p>
          <button type="button" className="btn btn-primary" onClick={reloadStats}>
            <Icon name="undo" size={15} />
            Try Again
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="card" data-feature-off={key}>
      <div className="card-body" style={{ padding: "44px 24px", textAlign: "center" }}>
        <span className="h-ic t-navy" style={{ margin: "0 auto 14px" }}>
          <Icon name="lock" size={18} />
        </span>
        <h3 style={{ marginBottom: 6 }}>{LABELS[key] ?? "This module"} Is Turned Off</h3>
        <p className="sm muted" style={{ maxWidth: 460, margin: "0 auto 18px" }}>
          This module is disabled for your school. Ask the Super Admin to switch it on under Feature Toggles.
        </p>
        <button type="button" className="btn btn-primary" onClick={() => router.push("/owner")}>
          <Icon name="arrow" size={15} />
          Back To Overview
        </button>
      </div>
    </div>
  );
}
