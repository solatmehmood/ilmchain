import React from "react";
import type { Metadata } from "next";
import "@/styles/design.css";
import "@/styles/design-teacher.css";
import "@/styles/admin-pages.css";
import "@/styles/theme-ilmchain.css";
import "@/styles/theme-ilmchain-teacher.css";
import "@/styles/ilmchain-palette.css";
import "@/styles/week-grid.css";
import "@/styles/syllabus.css";
import "@/styles/design-fixes.css";
import { TeacherProvider } from "@/lib/services/teacherStore";
import { TeacherUiProvider } from "@/components/teacher/tcUi";
import { TeacherFeatureGuard } from "@/components/teacher/TeacherFeatureGuard";
import { ScheduleProvider } from "@/lib/services/scheduleStore";
import { DesignShell } from "@/components/design/DesignShell";

export const metadata: Metadata = { title: "Ilmchain · Teacher" };

export default function TeacherLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <TeacherProvider>
      <ScheduleProvider>
      <TeacherUiProvider>
        <DesignShell role="teacher">
          <TeacherFeatureGuard>{children}</TeacherFeatureGuard>
        </DesignShell>
      </TeacherUiProvider>
    </ScheduleProvider>
    </TeacherProvider>
  );
}
