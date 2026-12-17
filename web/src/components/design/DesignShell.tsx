"use client";

/**
 * ONE shared, role-config-driven design shell for every ported role.
 * DOM (topbar, sidebar, scrim, main > [#ticker] #content, bnav, menus, toasts host) lives in
 * ShellFrame; each role contributes only a config hook in ROLE_SHELL (nav items, tenant pill,
 * bell items, profile label, settings route, bnav ids, ticker/banner, quick-search + overlays).
 *   <DesignShell>                → Super Admin (default, design super-admin-locked.html)
 *   <DesignShell role="group">   → Executive Principal (design executive-principal-locked.html)
 *   <DesignShell role="admin">   → School Admin (design school-admin-locked.html)
 *   <DesignShell role="accountant"> → Accountant (design accountant-locked.html)
 *   <DesignShell role="teacher">  → Teacher (design teacher-locked.html)
 *   <DesignShell role="parent">   → Parent (design parent-locked.html)
 * Later roles add a config hook here — no new shell.
 * Styling: src/styles/design.css (+ the role's small override file) loaded by the role layout.
 */

import { Icon } from "@/components/design/Icon";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ROLE_NAV_ITEMS, MOBILE_BOTTOM_NAV_IDS, type NavItem } from "@/lib/config/navigation";
import { getAppToday } from "@/lib/services/authService";
import { useAuth } from "@/components/auth/AuthProvider";
import { useSuperAdmin } from "@/lib/services/superAdminStore";
import { useShell } from "@/lib/services/shellStore";
import { QuickSearch } from "@/components/design/QuickSearch";
import { ShellFrame, type ShellBellItem, type ShellFrameProps } from "@/components/design/ShellFrame";
import { useExecutiveShell } from "@/components/executive/executiveShellConfig";
import { useAdminShell } from "@/components/admin/adminShellConfig";
import { useAccountantShell } from "@/components/accountant/accountantShellConfig";
import { useTeacherShell } from "@/components/teacher/teacherShellConfig";
import { useParentShell } from "@/components/parent/parentShellConfig";
import { AddSchoolDrawer } from "@/components/super-admin/AddSchoolDrawer";
import { daysBetween, fdate, usd } from "@/lib/design/charts";
import { useToast } from "@/components/ui/ToastProvider";
import type { NotificationItem, Role } from "@/lib/types/domain";

/** Everything a role supplies to the shared shell. */
export type ShellConfig = Omit<ShellFrameProps, "children">;

/** Role → shell config hook. Add a role here when its design port lands. */
const ROLE_SHELL: Partial<Record<Role, () => ShellConfig>> = {
  superadmin: useSuperAdminShell,
  group: useExecutiveShell,
  admin: useAdminShell,
  accountant: useAccountantShell,
  teacher: useTeacherShell,
  parent: useParentShell,
};

export function DesignShell({ role = "superadmin", children }: { role?: Role; children: React.ReactNode }) {
  const useConfig = ROLE_SHELL[role];
  if (!useConfig) throw new Error(`DesignShell: no ROLE_SHELL config for role "${role}"`);
  return (
    <ConfiguredShell key={role} useConfig={useConfig}>
      {children}
    </ConfiguredShell>
  );
}

function ConfiguredShell({ useConfig, children }: { useConfig: () => ShellConfig; children: React.ReactNode }) {
  const config = useConfig();
  return <ShellFrame {...config}>{children}</ShellFrame>;
}

const NOTIF_TONE: Record<NotificationItem["tone"], string> = {
  amber: "t-amber",
  red: "t-red",
  green: "t-green",
  blue: "t-blue",
};

/** Super Admin shell config (design super-admin-locked.html). */
function useSuperAdminShell(): ShellConfig {
  const pathname = usePathname();
  const router = useRouter();
  const { schools, session } = useAuth();
  useShell();
  const { toast } = useToast();
  const { schools: saSchools, plans: saPlans, deletedSchools } = useSuperAdmin();
  // Design Super Admin bell: billing notifications built from the tenant list.
  const [readIds, setReadIds] = useState<Set<string>>(() => new Set());
  // Read ids survive a reload, kept per signed-in user.
  const readKey = session ? `ilm:sa-bell-read:${session.user.id}` : null;
  useEffect(() => {
    if (!readKey) return;
    try {
      const raw = window.localStorage.getItem(readKey);
      if (raw) setReadIds(new Set(JSON.parse(raw) as string[]));
    } catch {
      /* storage unavailable: read state stays in memory */
    }
  }, [readKey]);
  useEffect(() => {
    if (!readKey || readIds.size === 0) return;
    try {
      window.localStorage.setItem(readKey, JSON.stringify([...readIds]));
    } catch {
      /* storage unavailable */
    }
  }, [readKey, readIds]);
  const notifications = useMemo(() => {
    const priceOf = (t: string) => saPlans.find((p) => p.tier === t)?.monthlyFeePKR ?? 0;
    const L: Array<{ id: string; tone: NotificationItem["tone"]; icon: string; title: string; detail: string; targetRoute: string }> = [];
    saSchools
      .filter((x) => x.status === "Active" && x.nextInvoiceDate)
      .map((x) => ({ x, d: daysBetween(getAppToday(), x.nextInvoiceDate) }))
      .filter(({ d }) => d >= 0 && d <= 7)
      .sort((a, b) => a.d - b.d)
      .forEach(({ x, d }) =>
        L.push({
          id: `exp-${x.id}`,
          tone: "amber",
          icon: "alert",
          title: `${x.name} — Renews in ${d} day${d === 1 ? "" : "s"}`,
          detail: `${x.plan} plan · ${usd(priceOf(x.plan))} due on ${fdate(x.nextInvoiceDate)}`,
          targetRoute: `/super-admin/schools?open=${x.id}`,
        })
      );
    saSchools
      .filter((x) => x.status === "Grace")
      .forEach((x) =>
        L.push({
          id: `grace-${x.id}`,
          tone: "amber",
          icon: "clock",
          title: `${x.name} — Grace Period Active`,
          detail: `${usd(priceOf(x.plan))} overdue · grace window running before lockout`,
          targetRoute: `/super-admin/schools?open=${x.id}`,
        })
      );
    saSchools
      .filter((x) => x.status === "Locked")
      .forEach((x) =>
        L.push({
          id: `lock-${x.id}`,
          tone: "red",
          icon: "lock",
          title: `${x.name} — Post-Grace Lockout`,
          detail: `${usd(priceOf(x.plan))} unpaid · access locked`,
          targetRoute: `/super-admin/schools?open=${x.id}`,
        })
      );
    return L.map((n) => ({ ...n, read: readIds.has(n.id) }));
  }, [saSchools, saPlans, readIds]);
  // While a password change is forced the data APIs refuse every call: nothing to show in the bell, and links explain why.
  const [forced, setForced] = useState(false);
  useEffect(() => {
    setForced(new URLSearchParams(window.location.search).get("forcePasswordChange") === "1");
  }, [pathname]);
  const bellItems: ShellBellItem[] = (forced ? [] : notifications).map((n) => ({
    id: n.id,
    icon: n.icon,
    tone: NOTIF_TONE[n.tone],
    title: n.title,
    detail: n.detail,
    read: n.read,
    onGo: () => {
      // The Schools page reads ?open= only on mount, so on that page it is told directly.
      const openId = n.targetRoute.split("?open=")[1];
      if (openId && pathname === "/super-admin/schools") window.dispatchEvent(new CustomEvent("ilm:sa-open-school", { detail: openId }));
      else router.push(n.targetRoute);
    },
  }));
  const [qsAdd, setQsAdd] = useState(false);
  const openQsAdd = useCallback(() => setQsAdd(true), []);

  const pages: NavItem[] = ROLE_NAV_ITEMS.superadmin.filter((p) => p.id !== "sa-settings");
  const isActive = (p: NavItem) =>
    p.href === "/super-admin" ? pathname === p.href : pathname === p.href || pathname.startsWith(`${p.href}/`);

  return {
    role: "superadmin",
    roleLabel: "Super Admin",
    pages,
    isActive,
    navCount: { "sa-deleted": [deletedSchools.length, ""] },
    onNav: forced ? () => toast("Set a new password to continue.", "info") : undefined,
    bnavIds: [...MOBILE_BOTTOM_NAV_IDS.superadmin],
    shortLabels: { "Revenue And Growth": "Revenue" },
    bell: {
      label: "Billing Notifications",
      heading: "Billing Notifications",
      items: bellItems,
      onRead: (id) => setReadIds((s) => new Set(s).add(id)),
      onReadAll: () => {
        setReadIds(new Set(notifications.map((n) => n.id)));
        toast("All billing notifications marked as read.", "ok");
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
        <span className="crest-school platform">IC</span>
        <div className="st-txt">
          <b>Ilmchain Platform</b>
          <span>
            {saSchools.length} tenant {saSchools.length === 1 ? "school" : "schools"}
          </span>
        </div>
      </div>
    ),
    settingsHref: "/super-admin/settings",
    extras: (
      <>
        <QuickSearch onAddSchool={openQsAdd} />
        <AddSchoolDrawer
          open={qsAdd}
          onClose={() => setQsAdd(false)}
          onView={(id) => router.push(`/super-admin/schools?open=${id}`)}
        />
      </>
    ),
  };
}
