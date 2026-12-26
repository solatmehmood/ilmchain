"use client";

/**
 * Accountant config for the shared DesignShell (ROLE_SHELL.accountant).
 * Mirrors design-preview/accountant-locked.html: NAV.accountant (side-label "Accountant", no groups),
 * BNAV.accountant, NAV_COUNT (ac-defaulters, ac-classes), notifications() accountant branch,
 * renderSidebar() campus tenant pill, renderTicker(), banner() and cmdkAll() for role accountant.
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
import { pf } from "@/components/executive/gpKit";
import { feeSt, isOverdue, useAcUi, useAcView } from "@/components/accountant/acUi";
import { AccountantOverlayHost } from "@/components/accountant/AccountantOverlays";

/** Design NAV.accountant order (`f` = design feature gate; app feature keys use the same names). App id ac-class-fees = design ac-classes. */
const AC_NAV: Array<{ id: string; f?: string }> = [
  { id: "ac-overview", f: "fees" },
  { id: "ac-challans", f: "fees" },
  { id: "ac-collections", f: "fees" },
  { id: "ac-defaulters", f: "fees" },
  { id: "ac-payroll", f: "fees" },
  { id: "ac-guides", f: "guides" },
];
const MODULE_NAME: Record<string, string> = { fees: "Fees & Challans", guides: "How to Use Guides" };
/** Design BNAV.accountant. */
const AC_BNAV = ["ac-overview", "ac-challans", "ac-collections"];

export function useAccountantShell(): Omit<ShellFrameProps, "children"> {
  const pathname = usePathname();
  const router = useRouter();
  const { activeSchool } = useAuth();
  const { open, setUi, readNotifs, markNotifsRead, tkPaused, setTkPaused } = useAcUi();
  const v = useAcView();
  const { feat } = v;

  const all = ROLE_NAV_ITEMS.accountant;
  const pages: NavItem[] = AC_NAV.filter((n) => !n.f || feat(n.f))
    .map((n) => all.find((p) => p.id === n.id)!)
    .filter(Boolean);
  const off = AC_NAV.filter((n) => n.f && !feat(n.f));
  const offNames = [...new Set(off.map((o) => MODULE_NAME[o.f!]!))];
  const isActive = (p: NavItem) =>
    p.href === "/accountant" ? pathname === p.href : pathname === p.href || pathname.startsWith(`${p.href}/`);

  // The challan list and fee rules are drill-downs: leaving the page returns it to the class list.
  React.useEffect(() => {
    if (pathname !== "/accountant/challans") setUi({ chTab: "classes" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  // Design NAV_COUNT for role accountant.
  const odStudents = new Set(v.challans.filter((c) => isOverdue(c)).map((c) => c.student_id)).size;
  const noVoucher = v.students.filter((s) => !v.challans.some((c) => c.student_id === s.id && c.month === v.curMonth)).length;
  const pendingPayroll = v.payrollSlips.filter((p) => p.month === v.curMonth && p.status !== "Paid").length;
  const navCount: Record<string, [number | string, string]> = {
    "ac-defaulters": [odStudents, "red"],
    "ac-challans": [noVoucher, "amber"],
    ...(pendingPayroll ? { "ac-payroll": [pendingPayroll, "amber"] as [number, string] } : {}),
  };

  // Design notifications() accountant branch (max 6).
  const partial = v.challans.filter((c) => feeSt(c) === "Partial").length;
  const noticeItems = useSchoolNotices(readNotifs);
  const roleBellItems: ShellBellItem[] = useMemo(() => {
    const L: Array<Omit<ShellBellItem, "id" | "read">> = [];
    if (feat("fees")) {
      if (odStudents)
        L.push({ icon: "alert", tone: "t-red", title: pf(`${odStudents} students with overdue fees`), detail: "Send reminders from the Defaulters list", onGo: () => router.push("/accountant/defaulters") });
      if (partial)
        L.push({ icon: "clock", tone: "t-amber", title: pf(`${partial} partially paid challans`), detail: "Balances still outstanding", onGo: () => {
          setUi({ chTab: "challans", chStatus: "Partial", chMonth: "all", chCls: "all", chQ: "" });
          router.push("/accountant/challans");
        } });
    }
    return L.slice(0, 6).map((n, i) => {
      const id = `accountant-${i}-${n.title.slice(0, 18)}`;
      return { ...n, id, read: !!readNotifs[id] };
    });
  }, [feat, odStudents, partial, readNotifs, router, setUi]);
  const bellItems: ShellBellItem[] = [...noticeItems, ...roleBellItems];

  // Design cmdkAll() for role accountant (Switch role entries are preview-only and not ported).
  const qs: QuickSearchItem[] = useMemo(() => {
    const it: QuickSearchItem[] = [];
    pages.forEach((p) => it.push({ g: "Pages", ic: p.icon, tone: "t-blue", t: p.label, d: "Go to page", run: () => router.push(p.href) }));
    (
      [
        ["Record a payment", "wallet", () => open({ kind: "pay" })],
        ["Generate bulk challans", "file", () => open({ kind: "bulk" })],
        ["Generate monthly payroll", "briefcase", () => open({ kind: "gen-payroll" })],
      ] as Array<[string, string, () => void]>
    ).forEach(([t, ic, run]) => it.push({ g: "Actions", ic, tone: "t-green", t, d: "Quick action", run }));
    return it;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pages.length, router, open]);

  return {
    role: "accountant",
    roleLabel: "Accountant",
    initialsOf: initials,
    pages,
    // Design NAV.accountant guides label "How To Use" has no SHORT key → bnav falls back to "More".
    shortLabels: { "How To Use": "" },
    isActive,
    navCount,
    bnavIds: AC_BNAV,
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
    settingsHref: "/accountant/settings",
    ticker: schoolTicker(tkPaused, () => setTkPaused(!tkPaused), activeSchool),
    banner: schoolBanner(activeSchool),
    locked: activeSchool?.status === "Locked",
    extras: (
      <>
        <QuickSearchBox all={qs} />
        <AccountantOverlayHost />
      </>
    ),
  };
}
