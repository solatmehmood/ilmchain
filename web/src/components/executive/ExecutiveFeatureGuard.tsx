"use client";

import { usePathname, useRouter } from "next/navigation";
import { useGpCampuses } from "@/lib/services/executiveStore";
import { Icon } from "@/components/design/Icon";
import { useAuth } from "@/components/auth/AuthProvider";

/** Route-level gate for modules the Super Admin switched OFF. The sidebar hides them; this stops deep links. */
const PAGE_FEATURE: Record<string, string> = {
  "/executive/campuses": "campuses",
  "/executive/staff": "campuses",
  "/executive/finance": "campuses",
  "/executive/ops": "campuses",
  "/executive/complaints": "complaints",
  "/executive/notices": "campuses",
  "/executive/alumni": "campuses",
  "/executive/guides": "guides",
};

const LABELS: Record<string, string> = {
  campuses: "Multi-Campus Oversight",
  complaints: "Complaints And Feedback",
  guides: "How To Use",
};

export function ExecutiveFeatureGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { sfeat } = useGpCampuses();
  const { activeSchool } = useAuth();
  const key = PAGE_FEATURE[(pathname ?? "").replace(/\/$/, "")];

  // After a refresh the school (and its feature switches) arrives a moment later; until then no switch is known to be off.
  if (!activeSchool) return <div className="empty-row">Loading…</div>;
  if (!key || sfeat(key)) return <>{children}</>;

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
        <button type="button" className="btn btn-primary" onClick={() => router.push("/executive")}>
          <Icon name="arrow" size={15} />
          Back To Overview
        </button>
      </div>
    </div>
  );
}
