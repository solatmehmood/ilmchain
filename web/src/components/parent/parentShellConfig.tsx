"use client";

/**
 * Parent config for the shared DesignShell (ROLE_SHELL.parent).
 * Mirrors design-preview/parent-locked.html: NAV.parent (side-label "Parent / Student", no groups),
 * BNAV.parent, NAV_COUNT (p-fees unpaid challans of the shown child, p-ptm upcoming meetings, both amber),
 * notifications() parent branch, renderSidebar() campus tenant pill (+ "Parent Portal is turned off" note),
 * renderTicker(), banner() and cmdkAll() for role parent (one action: Submit complaint or feedback).
 */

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
import { fdate } from "@/lib/design/charts";
import { money } from "@/components/admin/adKit";
import { usePcUi, usePcView } from "@/components/parent/pcUi";
import { ParentOverlayHost } from "@/components/parent/ParentOverlays";
import { PC_GROUPS } from "@/components/parent/ParentTabs";

/** Design NAV.parent order (`f` = design feature gate). */
const PC_NAV: Array<{ id: string; f?: string }> = [
  { id: "p-overview" },
  { id: "p-fees", f: "fees" },
  { id: "p-diary", f: "diary" },
  { id: "p-timetable", f: "timetable" },
  { id: "p-syllabus", f: "syllabus" },
  { id: "p-online", f: "online" },
  { id: "p-tests", f: "testsched" },
  { id: "p-report", f: "exams" },
  { id: "p-remarks", f: "complaints" },
  { id: "p-complaints", f: "complaints" },
  { id: "p-ptm", f: "ptm" },
  { id: "p-guides", f: "guides" },
];
const MODULE_NAME: Record<string, string> = {
  fees: "Fees & Challans", diary: "Daily Diary & Notices", online: "Online Classes & Auto-Attendance", testsched: "Tests And Exams",
  timetable: "Timetable", syllabus: "Syllabus Tracking",
  exams: "Examinations", complaints: "Complaints & Feedback", ptm: "Parent-Teacher Meetings", guides: "How to Use Guides",
};
/** Design BNAV.parent. */
const PC_BNAV = ["p-overview", "p-fees", "p-diary"];

export function useParentShell(): Omit<ShellFrameProps, "children"> {
  const pathname = usePathname();
  const router = useRouter();
  const { activeSchool } = useAuth();
  const { open, setUi, readNotifs, markNotifsRead, tkPaused, setTkPaused } = usePcUi();
  const v = usePcView();
  const { feat } = v;

  const portalOff = !feat("portal");
  const all = ROLE_NAV_ITEMS.parent;
  // Design pagesFor(): parent with the portal feature off has no pages at all.
  const every: NavItem[] = portalOff
    ? []
    : PC_NAV.filter((n) => !n.f || feat(n.f))
        .map((n) => all.find((p) => p.id === n.id)!)
        .filter(Boolean);
  // Menu: Home, Fees, Diary and the two tab groups. A group opens its first page that is switched on.
  const pages: NavItem[] = [
    ...every.filter((p) => ["p-overview", "p-fees", "p-diary"].includes(p.id)),
    ...PC_GROUPS.flatMap((g) => {
      const first = portalOff ? undefined : g.tabs.find((t) => feat(t.f));
      return first ? [{ id: g.id, label: g.label, shortLabel: g.short, href: first.href, icon: g.icon, group: "Parent / Student" } as NavItem] : [];
    }),
  ];
  const off = PC_NAV.filter((n) => n.f && !feat(n.f));
  const offNames = [...new Set(off.map((o) => MODULE_NAME[o.f!]!.replace(/ & /g, " And ")))];
  const isActive = (p: NavItem) => {
    if (p.href === "/parent") return pathname === p.href;
    const hrefs = PC_GROUPS.find((g) => g.id === p.id)?.tabs.map((t) => t.href) ?? [p.href];
    return hrefs.some((h) => pathname === h || pathname.startsWith(`${h}/`));
  };

  // Design NAV_COUNT for role parent.
  const dueCount = v.challansOf(v.child).filter((c) => v.cBal(c) > 0).length;
  const ptmCount = v.ptms.filter((p) => p.status === "Upcoming" && p.date >= v.today && v.kids.some((k) => v.ptmForKid(p, k))).length;
  const navCount: Record<string, [number | string, string]> = { "p-fees": [dueCount, "amber"], "p-contact": [ptmCount, "amber"] };

  // Design notifications() parent branch (max 6).
  const noticeItems = useSchoolNotices(readNotifs);
  const roleBellItems: ShellBellItem[] = useMemo(() => {
    if (!feat("portal")) return [];
    const L: Array<Omit<ShellBellItem, "id" | "read">> = [];
    const due = v.challansOf(v.child).filter((c) => v.cBal(c) > 0);
    if (feat("fees") && due.length)
      L.push({ icon: "wallet", tone: "t-red", title: `${money(due.reduce((a, c) => a + v.cBal(c), 0))} fee due`, detail: `${due.length} challan${due.length > 1 ? "s" : ""} · ${v.child.name}`, onGo: () => {
        setUi({ pfTab: "challans" });
        router.push("/parent/fees");
      } });
    if (feat("diary"))
      v.diary
        .filter((e) => e.cls === v.child.className || e.cls === "All")
        .slice(0, 2)
        .forEach((e) => L.push({ icon: e.type === "Notice" ? "bell" : "book", tone: "t-blue", title: e.title, detail: `${e.type} · ${fdate(e.date)}`, onGo: () => {
          router.push("/parent/diary");
          open({ kind: "diary-view", id: e.id });
        } }));
    // Teacher notes keep their own id, so a second note with the same title still shows as unread.
    const notes: ShellBellItem[] = !feat("complaints") ? [] : v.teacherNotes.slice(0, 3).map((n) => ({ id: `tf-${n.id}`, read: !!readNotifs[`tf-${n.id}`], icon: "message", tone: n.type === "Appreciation" ? "t-green" : "t-amber", title: `${n.type}: ${n.area}`, detail: `${n.student} · ${n.teacher}`, onGo: () => {
      const kid = v.kids.find((k) => k.id === n.studentId);
      if (kid) v.store.setActiveChildId(kid.id);
      router.push("/parent/remarks");
      open({ kind: "tf-view", id: n.id });
    } }));
    return [...notes, ...L.slice(0, 6).map((n, i) => {
      const id = `parent-${i}-${n.title.slice(0, 18)}`;
      return { ...n, id, read: !!readNotifs[id] };
    })].slice(0, 6);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v.child, v.diary, v.teacherNotes, v.challansOf, readNotifs, router, open, setUi]);
  const bellItems: ShellBellItem[] = [...noticeItems, ...roleBellItems];

  // Design cmdkAll() for role parent (Switch role entries are preview-only and not ported).
  const qs: QuickSearchItem[] = useMemo(() => {
    const it: QuickSearchItem[] = [];
    every.forEach((p) => it.push({ g: "Pages", ic: p.icon, tone: "t-blue", t: p.label, d: "Go to page", run: () => router.push(p.href) }));
    it.push({ g: "Actions", ic: "message", tone: "t-green", t: "Submit complaint or feedback", d: "Quick action", run: () => open({ kind: "add-cf" }) });
    return it;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [every.length, router, open]);

  return {
    role: "parent",
    roleLabel: "Parent / Student",
    initialsOf: initials,
    pages,
    // Design SHORT has no key for "How To Use" → bnav falls back to "More".
    shortLabels: { "How To Use": "" },
    isActive,
    navCount,
    bnavIds: PC_BNAV,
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
    sideNote: portalOff ? (
      <div className="side-note">Parent Portal is turned off for this school.</div>
    ) : offNames.length ? (
      <div className="side-note">
        {off.length} page{off.length > 1 ? "s" : ""} hidden — {offNames.join(", ")} turned off by the platform admin.
      </div>
    ) : undefined,
    settingsHref: "/parent/settings",
    helpHref: !portalOff && feat("guides") ? "/parent/guides" : undefined,
    ticker: schoolTicker(tkPaused, () => setTkPaused(!tkPaused), activeSchool),
    banner: schoolBanner(activeSchool),
    locked: activeSchool?.status === "Locked",
    extras: (
      <>
        <QuickSearchBox all={qs} />
        <ParentOverlayHost />
      </>
    ),
  };
}
