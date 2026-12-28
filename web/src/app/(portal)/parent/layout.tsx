import React from "react";
import type { Metadata } from "next";
import "@/styles/design.css";
import "@/styles/design-parent.css";
import "@/styles/theme-ilmchain.css";
import "@/styles/theme-ilmchain-parent.css";
import "@/styles/ilmchain-palette.css";
import "@/styles/timetable.css";
import "@/styles/week-grid.css";
import "@/styles/syllabus.css";
import "@/styles/design-fixes.css";
import { ParentProvider } from "@/lib/services/parentStore";
import { ParentUiProvider } from "@/components/parent/pcUi";
import { ParentTabs } from "@/components/parent/ParentTabs";
import { ParentFeatureGuard } from "@/components/parent/ParentFeatureGuard";
import { ScheduleProvider } from "@/lib/services/scheduleStore";
import { DesignShell } from "@/components/design/DesignShell";

export const metadata: Metadata = { title: "Ilmchain · Parent" };

export default function ParentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <ParentProvider>
      <ScheduleProvider>
      <ParentUiProvider>
        <DesignShell role="parent">
          <ParentTabs />
          <ParentFeatureGuard>{children}</ParentFeatureGuard>
        </DesignShell>
      </ParentUiProvider>
    </ScheduleProvider>
    </ParentProvider>
  );
}
