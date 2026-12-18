import React from "react";
import type { Metadata } from "next";
import "@/styles/design.css";
import "@/styles/design-executive.css";
import "@/styles/theme-ilmchain.css";
import "@/styles/theme-ilmchain-executive.css";
import "@/styles/ilmchain-palette.css";
import "@/styles/design-fixes.css";
import { ExecutiveProvider } from "@/lib/services/executiveStore";
import { ExecutiveFeatureGuard } from "@/components/executive/ExecutiveFeatureGuard";
import { ScheduleProvider } from "@/lib/services/scheduleStore";
import { DesignShell } from "@/components/design/DesignShell";

export const metadata: Metadata = { title: "Ilmchain · Executive Principal" };

export default function ExecutiveLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ExecutiveProvider>
      <ScheduleProvider>
      <DesignShell role="group">
        <ExecutiveFeatureGuard>{children}</ExecutiveFeatureGuard>
      </DesignShell>
    </ScheduleProvider>
    </ExecutiveProvider>
  );
}
