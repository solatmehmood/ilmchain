"use client";

/** Parent menu groups (app-only, user 2026-12-28): five menu items; related pages share one as tabs. */

import React from "react";
import { usePathname, useRouter } from "next/navigation";
import { Segx } from "@/components/parent/pcKit";
import { usePcView } from "@/components/parent/pcUi";

export interface PcTab { href: string; label: string; f: string }
export const PC_GROUPS: Array<{ id: string; label: string; short: string; icon: string; tabs: PcTab[] }> = [
  {
    id: "p-studies", label: "Studies And Results", short: "Studies", icon: "award",
    tabs: [
      { href: "/parent/timetable", label: "Timetable", f: "timetable" },
      { href: "/parent/syllabus", label: "Syllabus", f: "syllabus" },
      { href: "/parent/tests", label: "Tests", f: "testsched" },
      { href: "/parent/online", label: "Online Classes", f: "online" },
      { href: "/parent/report-card", label: "Report Card", f: "exams" },
    ],
  },
  {
    id: "p-contact", label: "Feedback And Meetings", short: "Contact", icon: "message",
    tabs: [
      { href: "/parent/remarks", label: "Teacher Feedback", f: "complaints" },
      { href: "/parent/complaints", label: "Complaints And Feedback", f: "complaints" },
      { href: "/parent/ptm", label: "Parent Meetings", f: "ptm" },
    ],
  },
];

export function ParentTabs() {
  const pathname = (usePathname() ?? "").replace(/\/$/, "");
  const router = useRouter();
  const { feat } = usePcView();
  const group = PC_GROUPS.find((g) => g.tabs.some((t) => t.href === pathname));
  const tabs = group?.tabs.filter((t) => feat(t.f)) ?? [];
  if (!feat("portal") || tabs.length < 2) return null;
  return (
    <div className="mb seg-pills">
      <Segx cur={pathname} onPick={(href) => router.push(href)} opts={tabs.map((t): [string, string] => [t.href, t.label])} />
    </div>
  );
}
