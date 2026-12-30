"use client";

/**
 * School Owner ("group") config for the shared DesignShell (ROLE_SHELL.group).
 * Mirrors design-preview/executive-principal-locked.html: NAV.group, BNAV.group,
 * renderBell() non-superadmin branch, renderSidebar() school tenant pill, renderTicker(),
 * banner() and cmdkAll() for role group.
 */

import { openNote } from "@/lib/services/executiveCampus";
import React, { useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ROLE_NAV_ITEMS, type NavItem } from "@/lib/config/navigation";
import { schoolBanner, schoolTicker } from "@/components/design/schoolChrome";
import { getAppToday } from "@/lib/services/authService";
import { useAuth } from "@/components/auth/AuthProvider";
import { useExecutive, useGpCampuses } from "@/lib/services/executiveStore";
import { Icon } from "@/components/design/Icon";
import { QuickSearchBox, type QuickSearchItem } from "@/components/design/QuickSearch";
import type { ShellBellItem, ShellFrameProps } from "@/components/design/ShellFrame";
import { schoolLogoHTML, initials } from "@/lib/design/markup";
import { fdate } from "@/lib/design/charts";
import { designToast } from "@/lib/design/toasts";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { StaffCredentialsDrawer, StaffFormDrawer, useGuard } from "@/components/executive/ExecutiveOverlays";

/**
 * Design NAV.group order + the app-only "Complaints And Feedback" page (user-approved
 * 2026-12-10), placed after Attendance & Issues. `f` = design feature gate.
 */
const GROUP_NAV: Array<{ id: string; f: string }> = [
  { id: "gp-overview", f: "campuses" },
  { id: "gp-campus", f: "campuses" },
  { id: "gp-staff", f: "campuses" },
  { id: "gp-students", f: "students" },
  { id: "gp-finance", f: "campuses" },
  { id: "gp-ops", f: "campuses" },
  { id: "gp-results", f: "campuses" },
  { id: "gp-complaints", f: "complaints" },
  { id: "gp-alumni", f: "campuses" },
  { id: "gp-notices", f: "campuses" },
  { id: "gp-guides", f: "guides" },
];
const MODULE_NAME: Record<string, string> = {
  campuses: "Multi-Campus Oversight",
  guides: "How to Use Guides",
  complaints: "Complaints & Feedback",
};
/** Design BNAV.group. */
const GROUP_BNAV = ["gp-overview", "gp-campus", "gp-staff"];

export function useExecutiveShell(): Omit<ShellFrameProps, "children"> {
  const pathname = usePathname();
  const router = useRouter();
  const { activeSchool } = useAuth();
  const { ui, setUi, readNotifs, markNotifsRead, sessionName } = useExecutive();
  const { C, V, sfeat } = useGpCampuses();
  const guard = useGuard();
  const [staffForm, setStaffForm] = useState(false);

  const all = ROLE_NAV_ITEMS.group;
  const pages: NavItem[] = GROUP_NAV.filter((n) => sfeat(n.f)).map((n) => all.find((p) => p.id === n.id)!).filter(Boolean);
  const off = GROUP_NAV.filter((n) => !sfeat(n.f));
  // Students and Results read the database; the demo keeps the design's campus views.
  if (!isSupabaseConfigured()) for (let i = pages.length - 1; i >= 0; i--) if (pages[i]!.id === "gp-students" || pages[i]!.id === "gp-results") pages.splice(i, 1);
  const offNames = [...new Set(off.map((o) => MODULE_NAME[o.f]!))];
  const isActive = (p: NavItem) =>
    p.href === "/owner" ? pathname === p.href : pathname === p.href || pathname.startsWith(`${p.href}/`);

  // Design notifications() for role group, capped at 6 (renderBell non-superadmin branch).
  const bellItems: ShellBellItem[] = useMemo(() => {
    const L: Array<Omit<ShellBellItem, "id" | "read">> = [];
    C.forEach((c, i) => {
      const v = V[i]!;
      const o = v.complaints.filter((x) => x.status === "Open").length;
      const ops = { gpOpsCamp: c.id, gpOpsTab: "all", gpOpsQ: "" };
      const go = (patch: Parameters<typeof setUi>[0]) => () => {
        setUi(patch);
        router.push("/owner/ops");
      };
      if (o && sfeat("complaints"))
        L.push({ icon: "inbox", tone: "t-red", title: `${c.name} · ${o} open complaint${o > 1 ? "s" : ""}`, detail: openNote(v.complaints) === "Awaiting a first response" ? "Awaiting a first response from the campus" : openNote(v.complaints), onGo: isSupabaseConfigured() ? () => { setUi({ cfType: "all", cfCamp: c.id, cfStat: "open", cfQ: "" }); router.push("/owner/complaints"); } : go({ ...ops, gpOpsView: "issues", gpOpsStat: "open" }) });
      const nm = isSupabaseConfigured() ? v.att.unmarked : v.att.secUn, nmUnit = isSupabaseConfigured() ? "student" : "section";
      if (nm && sfeat("attendance"))
        L.push({ icon: "check", tone: "t-amber", title: `${c.name} · ${nm} ${nmUnit}${nm > 1 ? "s" : ""} not marked`, detail: `Attendance for ${fdate(getAppToday())}`, onGo: go({ ...ops, gpOpsView: "students", gpOpsStat: "all" }) });
    });
    return L.slice(0, 6).map((n, i) => {
      const id = `group-${i}-${n.title.slice(0, 18)}`;
      return { ...n, id, read: !!readNotifs[id] };
    });
  }, [C, V, sfeat, readNotifs, router, setUi]);

  // Design renderTicker(): school calendar strip (shared with every school role).
  const ticker = schoolTicker(!!ui.tkPaused, () => setUi({ tkPaused: !ui.tkPaused }), activeSchool);

  // Design banner(): Grace / Locked tenant status (shared with every school role).
  const st = activeSchool?.status;
  const banner = schoolBanner(activeSchool);

  // Design cmdkAll() for role group (Switch role entries are preview-only and not ported).
  const qs: QuickSearchItem[] = useMemo(() => {
    const it: QuickSearchItem[] = [];
    pages.forEach((p) => it.push({ g: "Pages", ic: p.icon, tone: "t-blue", t: p.label, d: "Go to page", run: () => router.push(p.href) }));
    (
      [
        ...(isSupabaseConfigured() ? [] : ([["Add a staff member", "user-plus", () => guard() && setStaffForm(true)]] as const)),
        ["Open staff directory", "users", () => router.push("/owner/staff")],
        ["Inspect a campus", "building", () => router.push("/owner/campuses")],
        ["Compare all campuses", "layers", () => router.push("/owner")],
      ] as Array<[string, string, () => void]>
    ).forEach(([t, ic, run]) => it.push({ g: "Actions", ic, tone: "t-green", t, d: "Quick action", run }));
    C.forEach((c) =>
      it.push({
        g: "Campuses",
        ic: "building",
        tone: "t-navy",
        t: c.name,
        d: `${c.area} · ${c.head}`,
        run: () => {
          setUi({ gpCampus: c.id, gpCampusOpen: true, gpCampusSub: null });
          router.push("/owner/campuses");
        },
      })
    );
    return it;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [C, pages.length, router, setUi]);

  const slug = activeSchool?.slug ?? "";
  return {
    role: "group",
    roleLabel: "School Owner",
    initialsOf: initials,
    pages,
    appOnlyNavIds: ["gp-students", "gp-results", "gp-complaints", "gp-alumni"],
    isActive,
    onNav: (p) => {
      // Design A.nav: opening Campus Selector from the menu resets it to the directory.
      if (p.id === "gp-campus") setUi({ gpCampusOpen: false, gpCampusSub: null });
    },
    bnavIds: GROUP_BNAV,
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
          <b>{activeSchool?.name}</b>
          <span>
            {C.length} {C.length === 1 ? "Campus" : "Campuses"} · Session {sessionName}
          </span>
          <span className="side-dom">
            <Icon name="globe" size={11} />
            ilmchain.com/{slug}
          </span>
        </div>
      </div>
    ),
    sideNote: activeSchool && offNames.length ? (
      <div className="side-note">
        {off.length} page{off.length > 1 ? "s" : ""} hidden — {offNames.join(", ")} turned off by the platform admin.
      </div>
    ) : undefined,
    settingsHref: "/owner/settings",
    ticker,
    banner,
    locked: st === "Locked",
    extras: (
      <>
        <QuickSearchBox all={qs} />
        <StaffFormDrawer open={staffForm} onClose={() => setStaffForm(false)} cid={C[0]?.id ?? ""} />
        <StaffCredentialsDrawer />
      </>
    ),
  };
}
