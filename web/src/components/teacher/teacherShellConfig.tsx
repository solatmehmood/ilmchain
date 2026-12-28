"use client";

/**
 * Teacher config for the shared DesignShell (ROLE_SHELL.teacher).
 * Mirrors design-preview/teacher-locked.html: NAV.teacher (side-label "Teacher", no groups),
 * BNAV.teacher, NAV_COUNT (t-attendance "Due", t-ptm next 7 days), notifications() teacher branch,
 * renderSidebar() campus tenant pill, renderTicker(), banner() and cmdkAll() for role teacher.
 * App-only page My Students (/teacher/students) is not in the design NAV → kept as a route only.
 */

import { isSupabaseConfigured } from "@/lib/supabase/env";
import React, { useMemo } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ROLE_NAV_ITEMS, type NavItem } from "@/lib/config/navigation";
import { useAuth } from "@/components/auth/AuthProvider";
import { Icon } from "@/components/design/Icon";
import { QuickSearchBox, type QuickSearchItem } from "@/components/design/QuickSearch";
import type { ShellBellItem, ShellFrameProps } from "@/components/design/ShellFrame";
import { useSchoolNotices } from "@/lib/services/useSchoolNotices";
import { schoolBanner, schoolTicker } from "@/components/design/schoolChrome";
import { schoolLogoHTML, initials } from "@/lib/design/markup";
import { designToast } from "@/lib/design/toasts";
import { addDays, fdate } from "@/lib/design/charts";
import { useTcUi, useTcView } from "@/components/teacher/tcUi";
import { TeacherOverlayHost } from "@/components/teacher/TeacherOverlays";

/** Design NAV.teacher order (`f` = design feature gate). App id t-exams = design t-marks. */
const TC_NAV: Array<{ id: string; f?: string }> = [
  { id: "t-overview" },
  { id: "t-attendance", f: "attendance" },
  { id: "t-diary", f: "diary" },
  { id: "t-timetable", f: "timetable" },
  { id: "t-syllabus", f: "syllabus" },
  { id: "t-online", f: "online" },
  { id: "t-tests", f: "testsched" },
  { id: "t-exams", f: "exams" },
  { id: "t-promotion", f: "students" },
  { id: "t-feedback", f: "complaints" },
  { id: "t-ptm", f: "ptm" },
  { id: "t-guides", f: "guides" },
];
const MODULE_NAME: Record<string, string> = {
  attendance: "Attendance", diary: "Daily Diary & Notices", online: "Online Classes & Auto-Attendance", testsched: "Tests And Exams",
  timetable: "Timetable", syllabus: "Syllabus Tracking",
  exams: "Examinations", complaints: "Complaints & Feedback", ptm: "Parent-Teacher Meetings", guides: "How to Use Guides",
};
/** Design BNAV.teacher. */
const TC_BNAV = ["t-overview", "t-attendance", "t-diary"];

export function useTeacherShell(): Omit<ShellFrameProps, "children"> {
  const pathname = usePathname();
  const router = useRouter();
  const { activeSchool } = useAuth();
  const { open, ui, readNotifs, markNotifsRead, tkPaused, setTkPaused } = useTcUi();
  const v = useTcView();
  const { feat } = v;

  const all = ROLE_NAV_ITEMS.teacher;
  const pages: NavItem[] = TC_NAV.filter((n) => !n.f || feat(n.f))
    .map((n) => all.find((p) => p.id === n.id)!)
    .filter(Boolean);
  const off = TC_NAV.filter((n) => n.f && !feat(n.f));
  const offNames = [...new Set(off.map((o) => MODULE_NAME[o.f!]!))];
  const isActive = (p: NavItem) => (p.href === "/teacher" ? pathname === p.href : pathname === p.href || pathname.startsWith(`${p.href}/`));

  // Design NAV_COUNT for role teacher.
  const homeCls = v.ctClasses[0] ?? v.myClasses[0] ?? "";
  const navCount: Record<string, [number | string, string]> = {
    "t-attendance": [!homeCls || v.registers[`${homeCls}|${v.today}`] ? 0 : "Due", "amber"],
    "t-ptm": [v.ptmScope.filter((p) => p.status === "Upcoming" && p.date >= v.today && p.date <= addDays(v.today, 7)).length, ""],
  };

  // Design notifications() teacher branch (max 6).
  const noticeItems = useSchoolNotices(readNotifs);
  const roleBellItems: ShellBellItem[] = useMemo(() => {
    const L: Array<Omit<ShellBellItem, "id" | "read">> = [];
    if (feat("attendance") && !v.registers[`${ui.att.cls}|${v.today}`])
      L.push({ icon: "check", tone: "t-amber", title: `Attendance not marked · ${ui.att.cls}`, detail: fdate(v.today), onGo: () => router.push("/teacher/attendance") });
    if (feat("complaints"))
      v.complaints
        .filter((c) => c.thread.length)
        .slice(0, 2)
        .forEach((c) => L.push({ icon: "message", tone: "t-blue", title: `Reply on “${c.subject}”`, detail: `${c.thread[c.thread.length - 1]!.by} · ${c.status}`, onGo: () => {
          router.push("/teacher/feedback");
          open({ kind: "fb-view", id: c.id });
        } }));
    return L.slice(0, 6).map((n, i) => {
      const id = `teacher-${i}-${n.title.slice(0, 18)}`;
      return { ...n, id, read: !!readNotifs[id] };
    });
  }, [feat, v.registers, v.complaints, v.today, ui.att.cls, readNotifs, router, open]);
  const bellItems: ShellBellItem[] = [...noticeItems, ...roleBellItems];

  // Design cmdkAll() for role teacher (Switch role entries are preview-only and not ported).
  const qs: QuickSearchItem[] = useMemo(() => {
    const it: QuickSearchItem[] = [];
    pages.forEach((p) => it.push({ g: "Pages", ic: p.icon, tone: "t-blue", t: p.label, d: "Go to page", run: () => router.push(p.href) }));
    (
      [
        ...(v.myClasses.length ? [["Post diary or notice", "send", () => open({ kind: "add-diary" })] as const] : []),
        ...(v.myClasses.length ? [["Schedule online class", "video", () => feat("online") && open({ kind: "add-online" })] as const] : []),
        ...(v.myClasses.length ? [["Schedule a test", "clip", () => feat("testsched") && open({ kind: "add-test" })] as const] : []),
        ["Submit teacher feedback", "message", () => open({ kind: "add-feedback" })],
      ] as Array<[string, string, () => void]>
    ).forEach(([t, ic, run]) => it.push({ g: "Actions", ic, tone: "t-green", t, d: "Quick action", run }));
    return it;
  }, [pages, feat, router, open]);

  return {
    role: "teacher",
    roleLabel: "Teacher",
    initialsOf: initials,
    pages,
    // Design NAV.teacher guides label "How To Use" has no SHORT key → bnav falls back to "More".
    shortLabels: { "How To Use": "" },
    appOnlyNavIds: ["t-promotion"],
    isActive,
    navCount,
    bnavIds: TC_BNAV,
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
        <span className="crest-logo" dangerouslySetInnerHTML={{ __html: schoolLogoHTML(34, activeSchool?.logoUrl) }} />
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
    settingsHref: "/teacher/settings",
    // Important items scroll in the top strip: announcements first, then meetings and tests, soonest first.
    ticker: schoolTicker(tkPaused, () => setTkPaused(!tkPaused), activeSchool, [
      ...noticeItems.slice(0, 4).map((n) => ({ icon: "bell", date: n.detail.split(" · ")[1] ?? "", title: n.title, who: "Announcement" })),
      ...[
        ...(feat("ptm") ? v.ptmScope.filter((p) => p.status === "Upcoming").map((p) => ({ on: p.date, icon: "calendar", title: p.agenda, who: p.cls })) : []),
        ...(feat("testsched") ? v.tests.filter((t) => t.mine !== false && !t.done && v.myClasses.includes(t.cls)).map((t) => ({ on: t.date, icon: "clip", title: `${t.subject} ${t.kind}`, who: t.cls })) : []),
      ]
        .filter((e) => e.on >= v.today)
        .sort((a, b) => a.on.localeCompare(b.on))
        .slice(0, 6)
        .map(({ on, ...e }) => ({ ...e, date: fdate(on) })),
    ]),
    banner: schoolBanner(activeSchool, { billing: !isSupabaseConfigured() }),
    locked: activeSchool?.status === "Locked",
    extras: (
      <>
        <QuickSearchBox all={qs} />
        <TeacherOverlayHost />
      </>
    ),
  };
}
