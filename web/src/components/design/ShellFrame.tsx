"use client";

/**
 * Role-agnostic design shell — exact DOM port of the design-preview shell
 * (header.topbar, aside.sidebar, .scrim, main.main > [#ticker] .content, nav.bnav).
 * Role wrappers (DesignShell = Super Admin, ExecutiveShell = School Owner)
 * pass the role-specific pieces (nav, bell list, tenant pill, ticker, banner, overlays).
 * Styling comes only from the role's verbatim design CSS (src/styles/design*.css).
 */

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { NavItem } from "@/lib/config/navigation";
import { ROLE_HOME_ROUTE, DEMO_TODAY } from "@/lib/services/authService";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { useAuth } from "@/components/auth/AuthProvider";
import { IlmchainAssistant } from "@/components/shared/IlmchainAssistant";
import { Icon } from "@/components/design/Icon";
import { DesignDrawer } from "@/components/design/kit";
import { BRAND_MARK_SVG, BRAND_NAME, avatarTone, dateChipLabel } from "@/lib/design/markup";
import { installChartTips } from "@/lib/design/charts";
import { installFitPass } from "@/lib/design/fit";
import { installGlobalTablePagination } from "@/components/design/TablePagination";
import { designToast, layoutToasts } from "@/lib/design/toasts";
import { setDesignToastSink } from "@/components/ui/ToastProvider";
import type { Role } from "@/lib/types/domain";

/** Design SHORT labels used by the mobile bottom nav (with the " & " → " And " variants). */
const SHORT_BASE: Record<string, string> = {
  "Schools & Billing": "Schools", "Staff Directory": "Staff", "All Campuses": "Campuses", "Campus Selector": "Campus",
  "Online Classes": "Online", "Test Schedule": "Tests", "Tests And Exams": "Tests", "Tests And Results": "Tests", "Overview & Subscriptions": "Schools",
  "Feature Toggles": "Features", "Billing & Lockout Rules": "Billing", "Overview & Session": "Overview",
  "Students & Admissions": "Students", "Complaints & Feedback": "Inbox", "Fees & Challans": "Challans", "Class Fees": "Classes",
  "Collections & Receipts": "Payments", "Defaulters List": "Defaulters", "Daily Attendance": "Attendance",
  "Daily Diary & Notices": "Diary", "Exam Marks": "Marks", "Fees & Receipts": "Fees",
  "Report Card": "Report", "Parent Meetings": "Meetings", "How to Use": "Help", "How To Use": "Help",
};
export const SHORT: Record<string, string> = { ...SHORT_BASE };
Object.keys(SHORT_BASE).forEach((k) => {
  if (k.includes(" & ")) SHORT[k.replace(/ & /g, " And ")] = SHORT_BASE[k];
});

function shellInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

export interface ShellBellItem {
  id: string;
  icon: string;
  /** Design tone class, e.g. "t-red". */
  tone: string;
  title: string;
  detail: string;
  read: boolean;
  /** Full text of an item with no page of its own (school announcements): the click opens it in a drawer. */
  body?: string;
  onGo: () => void;
}

export interface ShellBell {
  /** aria-label / title of the bell button. */
  label: string;
  /** Menu heading text. */
  heading: string;
  items: ShellBellItem[];
  onRead: (id: string) => void;
  onReadAll: () => void;
  /** Rendered when the list is empty. */
  empty: React.ReactNode;
}

export interface ShellFrameProps {
  role: Role;
  roleLabel: string;
  /** Initials used by the avatar (design initials() differs per role wrapper). */
  initialsOf?: (name: string) => string;
  pages: NavItem[];
  isActive: (p: NavItem) => boolean;
  /** NAV_COUNT: page id → [count, tone class]. */
  navCount?: Record<string, [number | string, string]>;
  /** App-only nav items (not in the design NAV): skipped when numbering design tile tones (tn-i). */
  appOnlyNavIds?: string[];
  /** Design renderSidebar() grouped nav (school admin NAV `grp`): `.nav-grp` headers from NavItem.group, no `.side-label`. */
  navGroups?: boolean;
  /** Per-role bnav short-label overrides (design SHORT differs by role, e.g. admin "How To Use" → "More"). */
  shortLabels?: Record<string, string>;
  onNav?: (p: NavItem) => void;
  bnavIds: string[];
  bell: ShellBell;
  tenant: React.ReactNode;
  sideNote?: React.ReactNode;
  settingsHref: string;
  /** Adds "How To Use" to the profile menu (Parent: it is not in the sidebar). */
  helpHref?: string;
  /** #ticker element rendered inside main before #content. */
  ticker?: React.ReactNode;
  /** Design banner() — first child of #content. */
  banner?: React.ReactNode;
  /** QuickSearch / role overlays mounted next to the shell. */
  extras?: React.ReactNode;
  /** body.is-locked (design: read-only lockout for school roles). */
  locked?: boolean;
  children: React.ReactNode;
}

export function ShellFrame({
  role,
  roleLabel,
  initialsOf = shellInitials,
  pages,
  isActive,
  navCount = {},
  appOnlyNavIds = [],
  navGroups = false,
  shortLabels,
  onNav,
  bnavIds: bnavBase,
  bell,
  tenant,
  sideNote,
  settingsHref,
  helpHref,
  ticker,
  banner,
  extras,
  locked = false,
  children,
}: ShellFrameProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { hydrated, session, pendingRedirect, activeSchool, signOut } = useAuth();
  const p_short = (label: string): string | undefined => (shortLabels && label in shortLabels ? shortLabels[label] : SHORT[label]);
  const [openMenu, setOpenMenu] = useState<null | "bell-menu" | "profile-menu">(null);
  const [today, setToday] = useState<string>("");
  const [notice, setNotice] = useState<ShellBellItem | null>(null);

  // Closing the bell panel marks what was shown as read (never via onReadAll, which toasts).
  const bellRef = useRef(bell);
  bellRef.current = bell;
  const prevMenu = useRef(openMenu);
  useEffect(() => {
    if (prevMenu.current === "bell-menu" && openMenu !== "bell-menu") {
      bellRef.current.items.filter((n) => !n.read).forEach((n) => bellRef.current.onRead(n.id));
    }
    prevMenu.current = openMenu;
  }, [openMenu]);

  // Same session/role guard as AppShell.
  useEffect(() => {
    if (!hydrated) return;
    if (!session) {
      if (!pendingRedirect) router.replace("/login");
      return;
    }
    if (session.user.role !== role) router.replace(ROLE_HOME_ROUTE[session.user.role]);
  }, [hydrated, pendingRedirect, router, session, role]);

  useEffect(
    () => setToday(dateChipLabel(isSupabaseConfigured() ? new Date() : new Date(`${DEMO_TODAY}T00:00:00`))),
    []
  );

  // Close mobile sidebar + menus on navigation (design: set-role / nav close side-open).
  useEffect(() => {
    document.body.classList.remove("side-open");
    setOpenMenu(null);
    window.scrollTo(0, 0);
  }, [pathname]);

  useEffect(() => installChartTips(), []);
  useEffect(() => installFitPass(), []);

  // Route every useToast() call through the design toast DOM while this shell is mounted.
  useEffect(() => {
    setDesignToastSink((title, tone, detail, action) => designToast(title, tone, detail, action));
    return () => setDesignToastSink(null);
  }, []);

  // Design render(): replay .view-enter on the content node whenever the page changes.
  const contentRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    el.classList.remove("view-enter");
    void el.offsetWidth;
    el.classList.add("view-enter");
    const t = setTimeout(() => el.classList.remove("view-enter"), 1300);
    return () => clearTimeout(t);
  }, [pathname, hydrated]);

  // Global table pagination (20 records/page across all roles when > 20 rows).
  useEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    return installGlobalTablePagination(el);
  }, [pathname, hydrated]);

  // Body classes are owned by this shell while mounted.
  useEffect(() => {
    return () => {
      document.body.classList.remove("side-open", "side-collapsed", "is-locked");
    };
  }, []);
  useEffect(() => {
    document.body.classList.toggle("is-locked", locked);
  }, [locked]);

  // Design: click outside .menu-wrap closes menus; Escape closes mobile sidebar.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (!(e.target as Element).closest?.(".menu-wrap")) setOpenMenu(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        document.body.classList.remove("side-open");
        setOpenMenu(null);
      }
    };
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  const toggleSidebar = useCallback(() => {
    if (window.innerWidth <= 900) document.body.classList.toggle("side-open");
    else document.body.classList.toggle("side-collapsed");
  }, []);
  const closeSidebar = useCallback(() => document.body.classList.remove("side-open"), []);

  const activePage = pages.find(isActive);

  // Sliding active indicator (design placeNavInd()).
  const navListRef = useRef<HTMLDivElement | null>(null);
  const indRef = useRef<HTMLSpanElement | null>(null);
  const indY = useRef<number | null>(null);
  useLayoutEffect(() => {
    const ind = indRef.current;
    const on = navListRef.current?.querySelector<HTMLElement>(".nav-item.on");
    if (!ind) return;
    if (!on) {
      ind.style.opacity = "0";
      return;
    }
    const y = on.offsetTop;
    if (indY.current === null || indY.current === y) {
      ind.style.transition = "none";
      ind.style.transform = `translateY(${y}px)`;
      ind.style.opacity = "1";
      indY.current = y;
      return;
    }
    ind.style.transition = "";
    ind.style.transform = `translateY(${y}px)`;
    ind.style.opacity = "1";
    indY.current = y;
  });

  if (!hydrated || !session || session.user.role !== role) {
    return (
      <main className="main">
        <div className="content" id="content" />
      </main>
    );
  }

  const person = session.user.name;
  const ini = initialsOf(person);
  const toggleMenu = (id: "bell-menu" | "profile-menu") => setOpenMenu((cur) => (cur === id ? null : id));
  const unreadCount = bell.items.filter((n) => !n.read).length;

  const bnavIds = bnavBase.filter((id) => pages.some((p) => p.id === id));
  pages.forEach((p) => {
    if (bnavIds.length < 3 && !bnavIds.includes(p.id)) bnavIds.push(p.id);
  });
  const bnavItems = bnavIds.map((id) => pages.find((p) => p.id === id)!);
  const inBar = activePage ? bnavIds.includes(activePage.id) : false;

  return (
    <>
      <header className="topbar">
        <div className="tb-left">
          <button
            className="icon-btn menu-toggle"
            onClick={toggleSidebar}
            aria-label="Open menu"
            aria-controls="sidebar"
            title="Menu"
          >
            <span className="tg-desk">
              <Icon name="sidebar" />
            </span>
            <span className="tg-mob">
              <Icon name="menu" />
              <span className="tg-l">Menu</span>
            </span>
          </button>
          <div className="brand">
            <span
              className="brand-mark"
              aria-hidden="true"
              dangerouslySetInnerHTML={{ __html: BRAND_MARK_SVG }}
            />
            <span className="brand-name">{BRAND_NAME}</span>
          </div>
        </div>
        <div className="tb-right">
          <div className="menu-wrap bell" id="bell-wrap">
            <button
              className="icon-btn"
              onClick={() => toggleMenu("bell-menu")}
              aria-label={bell.label}
              title={bell.label}
            >
              <Icon name="bell" size={18} />
              {unreadCount > 0 ? <span className="dotc">{unreadCount}</span> : null}
            </button>
            <div
              className={`menu wide${openMenu === "bell-menu" ? " open" : ""}`}
              id="bell-menu"
              role="menu"
              style={{ minWidth: 340, paddingBottom: 4 }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "8px 12px",
                  borderBottom: "1px solid var(--border)",
                }}
              >
                <span className="strong" style={{ fontSize: "12.5px", color: "var(--text)" }}>
                  {bell.heading} {unreadCount ? <span className="muted">({unreadCount} unread)</span> : null}
                </span>
                {unreadCount ? (
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{ height: 24, padding: "0 8px", fontSize: "11.5px" }}
                    onClick={(e) => {
                      e.stopPropagation();
                      bell.onReadAll();
                    }}
                  >
                    Mark All Read
                  </button>
                ) : (
                  <span className="sm muted">All read</span>
                )}
              </div>
              <div style={{ maxHeight: 268, overflowY: "auto" }}>
                {bell.items.length === 0
                  ? bell.empty
                  : bell.items.map((n) => (
                      <div
                        key={n.id}
                        className="notif"
                        style={{
                          display: "flex",
                          alignItems: "flex-start",
                          justifyContent: "space-between",
                          gap: 10,
                          opacity: n.read ? 0.58 : 1,
                          cursor: "pointer",
                        }}
                        onClick={() => {
                          setOpenMenu(null);
                          if (n.body !== undefined) {
                            bell.onRead(n.id);
                            setNotice(n);
                          } else n.onGo();
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "flex-start", gap: 10, minWidth: 0, flex: 1 }}>
                          <span className={`h-ic ${n.tone}`} style={{ flex: "none" }}>
                            <Icon name={n.icon} size={15} />
                          </span>
                          <span style={{ minWidth: 0 }}>
                            <b style={{ display: "block" }}>{n.title}</b>
                            <span style={{ display: "block" }}>{n.detail}</span>
                          </span>
                        </div>
                        {n.read ? (
                          <span className="sm muted" style={{ flex: "none", fontSize: 11, paddingTop: 2 }}>
                            Read
                          </span>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-sm"
                            style={{ height: 24, padding: "0 8px", fontSize: 11, flex: "none" }}
                            onClick={(e) => {
                              e.stopPropagation();
                              bell.onRead(n.id);
                            }}
                          >
                            Read
                          </button>
                        )}
                      </div>
                    ))}
              </div>
            </div>
          </div>
          <span className="date-chip">
            <Icon name="calendar" />
            {today}
          </span>
          <div className="menu-wrap" id="role-wrap">
            <button
              type="button"
              className="menu-btn"
              onClick={() => toggleMenu("profile-menu")}
              aria-haspopup="true"
              title="Account menu"
            >
              <span className="avatar" data-tone={avatarTone(ini)}>
                {session.user.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={session.user.avatarUrl} alt="" style={{ width: "100%", height: "100%", borderRadius: "50%", objectFit: "cover" }} />
                ) : (
                  ini
                )}
              </span>
              <span className="who">
                <b>{person}</b>
                <span>{roleLabel}</span>
              </span>
              <Icon name="chevron" size={14} />
            </button>
            <div
              className={`menu${openMenu === "profile-menu" ? " open" : ""}`}
              id="profile-menu"
              role="menu"
              style={{ minWidth: 230 }}
            >
              <div style={{ padding: "10px 12px 8px", borderBottom: "1px solid var(--border)", marginBottom: 4 }}>
                <div className="strong" style={{ fontSize: 13, color: "var(--text)" }}>
                  {person}
                </div>
                <div className="sm muted">{session.user.email}</div>
              </div>
              <button
                type="button"
                className="menu-item"
                role="menuitem"
                onClick={() => {
                  setOpenMenu(null);
                  router.push(settingsHref);
                }}
              >
                <span className="h-ic t-navy" style={{ width: 28, height: 28 }}>
                  <Icon name="sliders" size={14} />
                </span>
                <span>
                  <span className="mi-t">Account Settings</span>
                  <br />
                  <span className="mi-s">Name, phone, email And photo</span>
                </span>
              </button>
              {helpHref ? (
                <button
                  type="button"
                  className="menu-item"
                  role="menuitem"
                  onClick={() => {
                    setOpenMenu(null);
                    router.push(helpHref);
                  }}
                >
                  <span className="h-ic t-blue" style={{ width: 28, height: 28 }}>
                    <Icon name="help" size={14} />
                  </span>
                  <span>
                    <span className="mi-t">How To Use</span>
                    <br />
                    <span className="mi-s">Short guides</span>
                  </span>
                </button>
              ) : null}
              <div style={{ height: 1, background: "var(--border)", margin: "4px 6px" }} />
              <button
                type="button"
                className="menu-item"
                role="menuitem"
                style={{ color: "var(--red-tx)" }}
                onClick={() => {
                  setOpenMenu(null);
                  signOut();
                }}
              >
                <span className="h-ic t-red" style={{ width: 28, height: 28 }}>
                  <Icon name="lock" size={14} />
                </span>
                <span>
                  <span className="mi-t" style={{ color: "var(--red-tx)" }}>
                    Logout
                  </span>
                  <br />
                  <span className="mi-s">Sign out of {role === "superadmin" ? "Ilmchain" : activeSchool?.name ?? "Ilmchain"}</span>
                </span>
              </button>
            </div>
          </div>
        </div>
      </header>

      <aside className="sidebar" id="sidebar">
        <div className="side-scroll">
          <div className="side-mhead">
            <span>Menu</span>
            <button className="icon-btn side-x" onClick={closeSidebar} aria-label="Close menu">
              <Icon name="x" size={18} />
            </button>
          </div>
          {tenant}
          {navGroups ? null : <div className="side-label">{roleLabel}</div>}
          <div className="nav-list" ref={navListRef}>
            <span className="nav-ind" id="nav-ind" ref={indRef} />
            {pages.map((p, i) => {
              const [c, tone] = navCount[p.id] ?? [0, ""];
              const tn = appOnlyNavIds.includes(p.id) ? i : pages.slice(0, i).filter((x) => !appOnlyNavIds.includes(x.id)).length;
              const grp =
                navGroups && p.group && p.group !== pages[i - 1]?.group ? (
                  <div className="nav-grp">
                    <span>{p.group}</span>
                  </div>
                ) : null;
              return (
                <React.Fragment key={p.id}>
                {grp}
                <Link
                  href={p.href}
                  prefetch={true}
                  className={`nav-item ${isActive(p) ? "on" : ""}`}
                  title={p.label}
                  onClick={() => {
                    closeSidebar();
                    if (onNav) onNav(p);
                  }}
                >
                  <span className={`nav-tile tn-${tn % 6}`}>
                    <Icon name={p.icon} />
                  </span>
                  <span className="nav-t">{p.label}</span>
                  {c ? <span className={`nav-count ${tone}`}>{c}</span> : null}
                </Link>
                </React.Fragment>
              );
            })}
          </div>
          {sideNote}
        </div>
      </aside>
      <div className="scrim" onClick={closeSidebar} />

      <main className="main">
        {ticker}
        <div className="content" id="content" ref={contentRef}>
          {banner}
          {children}
        </div>
      </main>

      {extras}
      {role !== "superadmin" && activeSchool && activeSchool.features.assistant !== false ? <IlmchainAssistant /> : null}
      <DesignDrawer open={notice !== null} onClose={() => setNotice(null)} title={notice?.title ?? ""} icon="bell" sub={notice?.detail} noAutofocus>
        <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{notice?.body}</p>
      </DesignDrawer>
      <div className="toasts" id="toasts" aria-live="polite" onMouseEnter={layoutToasts} onMouseLeave={layoutToasts} />

      <nav className="bnav" id="bnav" aria-label="Quick navigation">
        {bnavItems.map((p) => {
          const on = activePage?.id === p.id;
          const [c, tone] = navCount[p.id] ?? [0, ""];
          return (
            <Link
              key={p.id}
              href={p.href}
              prefetch={true}
              className={`bn-it ${on ? "on" : ""}`}
              aria-current={on ? "page" : undefined}
              onClick={() => {
                if (onNav) onNav(p);
              }}
            >
              <span className="bn-ic">
                <Icon name={p.icon} size={20} />
                {c ? <i className={`bn-dot ${tone}`} /> : null}
              </span>
              <span className="bn-l">{p_short(p.label) ?? p.label}</span>
            </Link>
          );
        })}
        <button className={`bn-it ${inBar ? "" : "on"}`} onClick={toggleSidebar} aria-label="All pages">
          <span className="bn-ic">
            <Icon name="menu" size={20} />
          </span>
          <span className="bn-l">{inBar ? "More" : p_short(activePage?.label ?? "") || "More"}</span>
        </button>
      </nav>
    </>
  );
}
