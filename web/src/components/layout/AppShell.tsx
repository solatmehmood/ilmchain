"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Menu, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import {
  MOBILE_BOTTOM_NAV_IDS,
  ROLE_NAV_ITEMS,
  SCHOOL_TICKER_EVENTS,
  type NavItem,
} from "@/lib/config/navigation";
import { ROLE_HOME_ROUTE } from "@/lib/services/authService";
import { DEFAULT_SESSION } from "@/lib/services/mockData";
import { useAuth } from "@/components/auth/AuthProvider";
import { useSuperAdmin } from "@/lib/services/superAdminStore";
import { BillingBannerAndGate } from "@/components/auth/LockoutGate";
import { BellMenu } from "@/components/layout/BellMenu";
import { EventsTicker } from "@/components/layout/EventsTicker";
import { MobileBottomNav } from "@/components/layout/MobileBottomNav";
import { ProfileDrawer } from "@/components/layout/ProfileDrawer";
import { ProfileMenu } from "@/components/layout/ProfileMenu";
import { Sidebar } from "@/components/layout/Sidebar";
import { IlmchainAssistant } from "@/components/shared/IlmchainAssistant";
import { BRAND_MARK_SVG, BRAND_NAME } from "@/lib/design/markup";
import type { Role } from "@/lib/types/domain";

const PATH_PREFIX_TO_ROLE: Array<{ prefix: string; role: Role }> = [
  { prefix: "/super-admin", role: "superadmin" },
  { prefix: "/owner", role: "group" },
  { prefix: "/admin", role: "admin" },
  { prefix: "/accountant", role: "accountant" },
  { prefix: "/teacher", role: "teacher" },
  { prefix: "/parent", role: "parent" },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { hydrated, session, pendingRedirect, activeSchool, schools, signOut } =
    useAuth();
  const { deletedSchools } = useSuperAdmin();
  const deletedCount = deletedSchools.length;
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileDrawerOpen, setProfileDrawerOpen] = useState(false);

  const expectedRole = useMemo<Role | null>(() => {
    const match = PATH_PREFIX_TO_ROLE.find(
      (entry) =>
        pathname === entry.prefix || pathname.startsWith(`${entry.prefix}/`)
    );
    return match?.role ?? null;
  }, [pathname]);

  // Enforce authenticated session & strict role prefix isolation across all portal routes
  useEffect(() => {
    if (!hydrated) return;
    if (!session) {
      if (!pendingRedirect) {
        router.replace("/login");
      }
      return;
    }
    if (expectedRole && session.user.role !== expectedRole) {
      router.replace(ROLE_HOME_ROUTE[session.user.role]);
    }
  }, [expectedRole, hydrated, pendingRedirect, router, session]);

  // Close mobile menu on route change
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  const navItems = useMemo<NavItem[]>(() => {
    if (!session) return [];
    const baseItems = ROLE_NAV_ITEMS[session.user.role];
    if (session.user.role === "superadmin" || !activeSchool) return baseItems;
    return baseItems.filter((item) => {
      if (!item.featureKey) return true;
      if (activeSchool.features[item.featureKey] === false) return false;
      // Campus-level override set from Super Admin → Feature Toggles.
      const campus = session.user.campus_id
        ? activeSchool.campuses.find((c) => c.id === session.user.campus_id)
        : undefined;
      return campus?.features[item.featureKey] !== false;
    });
  }, [activeSchool, session]);

  const bottomNavItems = useMemo<NavItem[]>(() => {
    if (!session) return [];
    const targetIds = MOBILE_BOTTOM_NAV_IDS[session.user.role];
    const resolved = targetIds
      .map((id) => navItems.find((n) => n.id === id))
      .filter((x): x is NavItem => Boolean(x));
    return resolved.length >= 3 ? resolved : navItems.slice(0, 3);
  }, [navItems, session]);

  if (
    !hydrated ||
    !session ||
    (expectedRole && session.user.role !== expectedRole)
  ) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-canvas p-6">
        <div className="rounded-xl border border-line bg-surface px-5 py-4 text-[13.5px] font-medium text-ink-2 shadow-sg-xs">
          Verifying Session Boundaries…
        </div>
      </main>
    );
  }

  const isSuperAdmin = session.user.role === "superadmin";
  const scopeTitle = isSuperAdmin
    ? "Ilmchain Platform"
    : activeSchool?.name ?? "School Portal";
  const campusName = !session.user.campus_id
    ? "All Campuses"
    : activeSchool?.campuses.find((c) => c.id === session.user.campus_id)
        ?.name ?? "Assigned Campus";
  const scopeSubtitle = isSuperAdmin
    ? `${schools.length} tenant schools`
    : session.user.campus_id
    ? `${campusName} · Session ${DEFAULT_SESSION.name}`
    : `${activeSchool?.campuses.length ?? 0} Campuses · Session ${DEFAULT_SESSION.name}`;
  const scopeMeta = isSuperAdmin
    ? "ilmchain.com"
    : activeSchool
    ? `ilmchain.com/${activeSchool.slug}`
    : undefined;

  return (
    <div className="min-h-screen sg-app-bg text-ink">
      {/* Fixed Topbar (60px) */}
      <header className="fixed inset-x-0 top-0 z-40 flex h-[var(--header)] items-center justify-between gap-2 border-b border-line bg-[var(--shell-topbar-bg)] pl-[14px] pr-[20px] backdrop-blur-md">
        <div className="flex min-w-0 items-center gap-2.5">
          {/* Desktop Collapse Button */}
          <button
            type="button"
            id="sg-sidebar-collapse-btn"
            aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            onClick={() => setSidebarCollapsed((c) => !c)}
            className="hidden h-[34px] w-[34px] place-items-center rounded-[8px] border border-transparent text-[var(--text-2)] transition hover:bg-fill hover:text-ink lg:grid"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="h-[17px] w-[17px]" />
            ) : (
              <PanelLeftClose className="h-[17px] w-[17px]" />
            )}
          </button>

          {/* Mobile/Tablet Menu Button */}
          <button
            type="button"
            id="sg-mobile-menu-btn"
            aria-label="Open navigation menu"
            onClick={() => setMobileMenuOpen(true)}
            className="grid h-[34px] w-[34px] place-items-center rounded-[8px] border border-transparent text-[var(--text-2)] transition hover:bg-fill hover:text-ink lg:hidden"
          >
            <Menu className="h-[17px] w-[17px]" />
          </button>

          {/* Brand Mark */}
          <Link
            href={ROLE_HOME_ROUTE[session.user.role]}
            className="flex min-w-0 items-center gap-2.5"
          >
            <span
              className="grid h-[30px] w-[30px] shrink-0 place-items-center rounded-[8px] bg-[var(--shell-sidebar-bg)]"
              aria-hidden="true"
              dangerouslySetInnerHTML={{ __html: BRAND_MARK_SVG }}
            />
            <div className="min-w-0">
              <span className="truncate font-display text-[15px] font-extrabold tracking-tight text-ink">
                {BRAND_NAME}
              </span>
            </div>
          </Link>
        </div>

        {/* Topbar Right Controls */}
        <div className="flex items-center gap-[6px]">
          <BellMenu />
          <ProfileMenu onOpenProfile={() => setProfileDrawerOpen(true)} />
        </div>
      </header>

      {/* Sidebar (Desktop + Mobile Slide-Over) */}
      <Sidebar
        items={navItems}
        collapsed={sidebarCollapsed}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        scopeTitle={scopeTitle}
        scopeSubtitle={scopeSubtitle}
        scopeMeta={scopeMeta}
        isPlatform={isSuperAdmin}
        logoUrl={isSuperAdmin ? undefined : activeSchool?.logoUrl}
        navCounts={
          isSuperAdmin
            ? { "sa-deleted": deletedCount }
            : undefined
        }
      />

      {/* Main Content Area */}
      <div
        className={`min-h-screen pt-[var(--header)] pb-[var(--shell-bottom-nav)] transition-[padding] duration-200 md:pb-8 ${
          sidebarCollapsed
            ? "lg:pl-[var(--side-c)]"
            : "lg:pl-[var(--side)]"
        }`}
      >
        {!isSuperAdmin ? <EventsTicker events={SCHOOL_TICKER_EVENTS} /> : null}
        <div className="mx-auto max-w-[var(--shell-content-max)] px-[16px] pb-[24px] pt-[20px] sm:px-[24px] sm:pb-[32px] sm:pt-[24px] lg:px-[36px] lg:pb-[48px] lg:pt-[28px]">
          <BillingBannerAndGate
            school={isSuperAdmin ? null : activeSchool}
            onSignOut={() => signOut()}
          >
            {children}
          </BillingBannerAndGate>
        </div>
      </div>

      {/* Self-Service Profile Drawer */}
      <ProfileDrawer
        open={profileDrawerOpen}
        onClose={() => setProfileDrawerOpen(false)}
      />

      {/* Mobile Bottom Navigation */}
      <MobileBottomNav
        items={bottomNavItems}
        onOpenMore={() => setMobileMenuOpen(true)}
      />

      {/* Role-Scoped Ilmchain AI Assistant */}
      <IlmchainAssistant />
    </div>
  );
}
