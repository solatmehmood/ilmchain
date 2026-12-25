"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";

/** Roles whose layout renders the shared design-exact DesignShell (see <role>/layout.tsx). */
const DESIGN_SHELL_PREFIXES = ["/super-admin", "/owner", "/admin", "/accountant", "/teacher", "/parent"];

/** Ported roles render DesignShell from their layout; every other role still uses AppShell. */
export function PortalShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (DESIGN_SHELL_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return <>{children}</>;
  }
  return <AppShell>{children}</AppShell>;
}
