"use client";

import { usePathname, useRouter } from "next/navigation";
import { useAcView } from "@/components/accountant/acUi";
import { Icon } from "@/components/design/Icon";

/** Route-level gate for fee modules the Super Admin switched OFF (the sidebar already hides them). */
const PAGE_FEATURE: Record<string, string> = {
  "/accountant/class-fees": "fees",
  "/accountant/challans": "fees",
  "/accountant/collections": "fees",
  "/accountant/defaulters": "fees",
  "/accountant/payroll": "fees",
  "/accountant/guides": "guides",
};

const LABELS: Record<string, string> = {
  fees: "Fees And Challans",
  guides: "How To Use",
};

export function AccountantFeatureGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { feat, loadState } = useAcView();
  const path = (pathname ?? "").replace(/\/$/, "");
  const key = PAGE_FEATURE[path];

  if (!key || feat(key)) {
    const needsData = path === "/accountant" || (key === "fees");
    if (!needsData || loadState === "ready") return <>{children}</>;
    return (
      <div className="card" data-loading={loadState} role="status">
        <div className="card-body" style={{ padding: "44px 24px", textAlign: "center" }}>
          <h3 style={{ marginBottom: 6 }}>{loadState === "loading" ? "Loading Fee Records…" : "Could Not Load Fee Records"}</h3>
          <p className="sm muted" style={{ maxWidth: 460, margin: "0 auto 18px" }}>
            {loadState === "loading" ? "Vouchers, payments and payroll will appear in a moment." : "Check your connection and try again."}
          </p>
          {loadState === "error" ? (
            <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
              Try Again
            </button>
          ) : null}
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
          This module is disabled for your school. Ask the Super Admin to switch it on under Feature Toggles for this
          campus.
        </p>
        <button type="button" className="btn btn-primary" onClick={() => router.push("/accountant")}>
          <Icon name="arrow" size={15} />
          Back To Overview
        </button>
      </div>
    </div>
  );
}
