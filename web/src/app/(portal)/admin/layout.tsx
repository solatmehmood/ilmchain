import React from "react";
import type { Metadata } from "next";
import "@/styles/design.css";
import "@/styles/design-admin.css";
import "@/styles/theme-ilmchain.css";
import "@/styles/theme-ilmchain-admin.css";
import "@/styles/ilmchain-palette.css";
import "@/styles/timetable.css";
import "@/styles/syllabus.css";
import "@/styles/admin-pages.css";
import "@/styles/design-fixes.css";
import { AdminProvider } from "@/lib/services/adminStore";
import { AdminUiProvider } from "@/components/admin/adminUi";
import { AdminFeatureGuard } from "@/components/admin/AdminFeatureGuard";
import { ScheduleProvider } from "@/lib/services/scheduleStore";
import { DesignShell } from "@/components/design/DesignShell";

export const metadata: Metadata = { title: "Ilmchain · School Admin" };

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AdminProvider>
      <ScheduleProvider>
      <AdminUiProvider>
        <DesignShell role="admin">
          <AdminFeatureGuard>{children}</AdminFeatureGuard>
        </DesignShell>
      </AdminUiProvider>
    </ScheduleProvider>
    </AdminProvider>
  );
}
