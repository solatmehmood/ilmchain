"use client";

/**
 * School Admin ("admin") config for the shared DesignShell (ROLE_SHELL.admin).
 * Mirrors design-preview/school-admin-locked.html: NAV.admin (grouped, `grp`), BNAV.admin,
 * NAV_COUNT, notifications() admin branch, renderSidebar() campus tenant pill, renderTicker(),
 * banner() and cmdkAll() for role admin.
 */

import { isOffType } from "@/lib/calendar/offDays";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { apiFetchStudentAttendance } from "@/lib/services/adminApi";
import { useEffect, useState } from "react";
import React, { useMemo } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ROLE_NAV_ITEMS, type NavItem } from "@/lib/config/navigation";
import { useAuth } from "@/components/auth/AuthProvider";
import { Icon } from "@/components/design/Icon";
import { QuickSearchBox, type QuickSearchItem } from "@/components/design/QuickSearch";
import type { ShellBellItem, ShellFrameProps } from "@/components/design/ShellFrame";
import { schoolBanner, schoolTicker } from "@/components/design/schoolChrome";
import { crestSVG, initials } from "@/lib/design/markup";
import { fdate } from "@/lib/design/charts";
import { designToast } from "@/lib/design/toasts";
import { useAdminUi, useAdminView } from "@/components/admin/adminUi";
import { AdminOverlayHost } from "@/components/admin/AdminOverlays";
import { famSuggestions, liveOnline, testClashDays } from "@/components/admin/adDerive";

/**
 * Design NAV.admin order (with `grp`) + the app-only "Attendance" page (kept, School group).
 * `f` = design feature gate (app feature keys use the same names).
 */
const ADMIN_NAV: Array<{ id: string; f?: string }> = [
  { id: "ad-overview" },
  { id: "ad-setup" },
  { id: "ad-staff" },
  { id: "ad-students", f: "students" },
  { id: "ad-siblings", f: "siblings" },
  { id: "ad-promotion", f: "students" },
  { id: "ad-alumni", f: "students" },
  { id: "ad-attendance", f: "attendance" },
  { id: "ad-timetable", f: "timetable" },
  { id: "ad-syllabus", f: "syllabus" },
  { id: "ad-online", f: "online" },
  { id: "ad-tests", f: "testsched" },
  { id: "ad-exams", f: "exams" },
  { id: "ad-ptm", f: "ptm" },
  { id: "ad-reports" },
  { id: "ad-expenses", f: "expenses" },
  { id: "ad-complaints", f: "complaints" },
  { id: "ad-guides", f: "guides" },
];
const MODULE_NAME: Record<string, string> = {
  students: "Students & Admissions",
  siblings: "Sibling Linking",
  attendance: "Attendance",
  online: "Online Classes & Auto-Attendance",
  timetable: "Timetable",
  syllabus: "Syllabus Tracking",
  testsched: "Tests And Exams",
  testreports: "Test Reports",
  exams: "Exams And Results",
  ptm: "Parent-Teacher Meetings",
  expenses: "Expenses & Assets",
  complaints: "Complaints & Feedback",
  guides: "How to Use Guides",
};
/** Design BNAV.admin. */
const ADMIN_BNAV = ["ad-overview", "ad-students", "ad-complaints"];

export function useAdminShell(): Omit<ShellFrameProps, "children"> {
  const pathname = usePathname();
  const router = useRouter();
  const { activeSchool } = useAuth();
  const { open, readNotifs, markNotifsRead, tkPaused, setTkPaused } = useAdminUi();
  const v = useAdminView();
  const { feat, issues, students, classLabels } = v;

  const all = ROLE_NAV_ITEMS.admin;
  const pages: NavItem[] = ADMIN_NAV.filter((n) => !n.f || feat(n.f) || (n.id === "ad-exams" && feat("testreports")))
    .map((n) => all.find((p) => p.id === n.id)!)
    .filter(Boolean);
  const off = ADMIN_NAV.filter((n) => n.f && !feat(n.f));
  const offNames = [...new Set(off.map((o) => MODULE_NAME[o.f!]!))];
  // Database mode: sections with no register today. Re-read on page change, so a saved register clears it.
  const attendanceOn = feat("attendance");
  const [markedIds, setMarkedIds] = useState<Set<string> | null>(null);
  useEffect(() => {
    if (!isSupabaseConfigured() || !attendanceOn) return;
    let alive = true;
    apiFetchStudentAttendance(v.today)
      .then((rows) => alive && setMarkedIds(new Set(rows.map((x) => x.admissionNo))))
      .catch(() => alive && setMarkedIds(null));
    return () => {
      alive = false;
    };
  }, [attendanceOn, v.today, pathname]);
  const unmarked = !isSupabaseConfigured()
    ? classLabels
    : markedIds
      ? classLabels.filter((c) => !students.some((x) => x.className === c && markedIds.has(x.id)))
      : [];
  const isActive = (p: NavItem) =>
    p.href === "/admin" ? pathname === p.href : pathname === p.href || pathname.startsWith(`${p.href}/`);

  // Design NAV_COUNT for role admin.
  const live = liveOnline(v.onlineClasses, v.today);
  const navCount: Record<string, [number | string, string]> = {
    "ad-complaints": [issues.filter((c) => c.status === "Open").length, "red"],
    "ad-siblings": [famSuggestions(students).length, "amber"],
    "ad-online": [live.length ? `${live.length} live` : 0, "live"],
    "ad-tests": [testClashDays(v.tests).length, "amber"],
  };

  // Design notifications() admin branch (max 6). Demo mode keeps no per-day register, so every section counts as not marked.
  const bellItems: ShellBellItem[] = useMemo(() => {
    const L: Array<Omit<ShellBellItem, "id" | "read"> & { key: string }> = [];
    if (feat("complaints"))
      issues
        .filter((c) => c.status === "Open")
        .forEach((c) =>
          L.push({
            key: `issue-${c.id}`,
            icon: "inbox",
            tone: "t-red",
            title: c.subject,
            detail: `${c.reporterName} · ${c.type} · ${fdate(c.date)}`,
            onGo: () => {
              router.push("/admin/complaints");
              open({ kind: "complaint", id: c.id });
            },
          })
        );
    if (attendanceOn && unmarked.length)
      L.push({
        key: `attendance-${v.today}`,
        icon: "check",
        tone: "t-amber",
        title: `${unmarked.length} section${unmarked.length > 1 ? "s" : ""} not marked today`,
        detail: unmarked.join(", "),
        onGo: () => router.push("/admin/attendance"),
      });
    return L.slice(0, 6).map(({ key, ...n }) => {
      // Keyed by what the item is about, so a new complaint never inherits an older one's read state.
      const id = `admin-${key}`;
      return { ...n, id, read: !!readNotifs[id] };
    });
  }, [feat, issues, classLabels, readNotifs, router, open, v.today]);

  // Design cmdkAll() for role admin (Switch role entries are preview-only and not ported).
  const qs: QuickSearchItem[] = useMemo(() => {
    const it: QuickSearchItem[] = [];
    pages.forEach((p) => it.push({ g: "Pages", ic: p.icon, tone: "t-blue", t: p.label, d: "Go to page", run: () => router.push(p.href) }));
    (
      [
        ...(feat("students") ? [["Add Student", "user-plus", () => open({ kind: "add-student" })] as [string, string, () => void]] : []),
        ...(feat("expenses") ? [["Record an expense", "receipt", () => open({ kind: "add-expense" })] as [string, string, () => void]] : []),
        ["Add to calendar", "calendar", () => open({ kind: "add-event" })],
        ["Edit academic session", "edit", () => open({ kind: "edit-session" })],
        ["Add staff member", "users", () => open({ kind: "add-staff" })],
      ] as Array<[string, string, () => void]>
    ).forEach(([t, ic, run]) => it.push({ g: "Actions", ic, tone: "t-green", t, d: "Quick action", run }));
    students.forEach((s) =>
      it.push({
        g: "Students",
        ic: "user",
        tone: "t-navy",
        t: s.name,
        d: `${s.id} · ${s.className} · guardian ${s.guardianName}`,
        run: () => {
          if (pathname !== "/admin/students") router.push("/admin/students");
          open({ kind: "student", id: s.id });
        },
      })
    );
    return it;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pages.length, students, router, open, pathname]);

  return {
    role: "admin",
    roleLabel: "School Admin",
    initialsOf: initials,
    pages,
    navGroups: true,
    // Design NAV.admin guides label "How To Use" has no SHORT key → bnav falls back to "More".
    shortLabels: { "How To Use": "" },
    appOnlyNavIds: ["ad-staff", "ad-attendance", "ad-promotion", "ad-alumni"],
    isActive,
    navCount,
    bnavIds: ADMIN_BNAV,
    bell: {
      label: "Notifications",
      heading: "Notifications",
      items: bellItems,
      onRead: (id) => markNotifsRead([id]),
      onReadAll: () => {
        markNotifsRead(bellItems.map((n) => n.id));
        designToast("All notifications marked as read.", "ok");
      },
      empty: (
        <div className="empty-row">
          <Icon name="check-circle" size={18} />
          <div className="mt-s">You’re all caught up.</div>
        </div>
      ),
    },
    tenant: (
      <div className="side-tenant">
        {v.profile.logo ? (
          <span className="crest-logo" style={{ overflow: "hidden", borderRadius: 8 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={v.profile.logo} alt={v.school} width={34} height={34} style={{ width: 34, height: 34, objectFit: "cover", display: "block" }} />
          </span>
        ) : (
          <span className="crest-logo" dangerouslySetInnerHTML={{ __html: crestSVG(34) }} />
        )}
        <div className="st-txt">
          <b>{v.school}</b>
          <span>
            {v.campusName} · Session {v.sess.name}
          </span>
          <span className="side-dom">
            <Icon name="globe" size={11} />
            ilmchain.com/{v.slug}
          </span>
        </div>
      </div>
    ),
    sideNote: offNames.length ? (
      <div className="side-note">
        {off.length} page{off.length > 1 ? "s" : ""} hidden — {offNames.join(", ")} turned off by the platform admin.
      </div>
    ) : undefined,
    settingsHref: "/admin/settings",
    // The campus's own calendar (owner, 2026-12-26): next events scroll in the top strip.
    ticker: schoolTicker(
      tkPaused,
      () => setTkPaused(!tkPaused),
      activeSchool,
      // Calendar entries and scheduled tests, soonest first.
      [
        ...v.events.map((e) => ({ on: e.date, title: e.title, who: e.who, icon: e.type === "Exam" ? "award" : isOffType(e.type) ? "sun" : e.type === "Academic" ? "book" : "calendar" })),
        ...(feat("testsched") ? v.tests.filter((t) => t.status !== "Completed").map((t) => ({ on: t.date, title: `${t.subject} ${t.testType || "Test"}`, who: t.className, icon: "clip" })) : []),
      ]
        .filter((e) => e.on >= v.today)
        .sort((a, b) => a.on.localeCompare(b.on))
        .slice(0, 8)
        .map(({ on, ...e }) => ({ ...e, date: fdate(on) }))
    ),
    banner: schoolBanner(activeSchool),
    locked: activeSchool?.status === "Locked",
    extras: (
      <>
        <QuickSearchBox all={qs} />
        <AdminOverlayHost />
      </>
    ),
  };
}
