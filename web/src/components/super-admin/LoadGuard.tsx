"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { EmptyState } from "@/components/design/kit";
import { useSuperAdmin } from "@/lib/services/superAdminStore";

/** Supabase mode: when the platform data did not load, say so instead of showing zeros or default settings. */
export function LoadGuard({ children }: { children: React.ReactNode }) {
  const { loadFailed } = useSuperAdmin();
  const path = usePathname();
  // Account settings and guides do not read the school, plan or billing data.
  if (!loadFailed || path.endsWith("/settings") || path.endsWith("/guides")) return <>{children}</>;
  return (
    <EmptyState icon="alert" title="Could Not Load Data" text="Check your connection, then try again.">
      <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
        Try Again
      </button>
    </EmptyState>
  );
}
