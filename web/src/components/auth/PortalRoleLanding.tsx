"use client";

import { isSupabaseConfigured } from "@/lib/supabase/env";
import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Building2,
  ExternalLink,
  LogOut,
  MapPin,
  Palette,
  RotateCcw,
  ShieldCheck,
  UserCheck,
  UserCog,
} from "lucide-react";
import {
  SCHOOL_ACCENT_PRESETS,
  type Role,
  type School,
} from "@/lib/types/domain";
import { DEFAULT_SESSION } from "@/lib/services/mockData";
import {
  AUTH_USERS,
  ROLE_HOME_ROUTE,
  ROLE_LABELS,
  type AuthDirectoryEntry,
} from "@/lib/services/authService";
import {
  formatDate,
  formatPKR,
  getGreeting,
  getInitials,
} from "@/lib/utils/format";
import { useAuth } from "@/components/auth/AuthProvider";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { Drawer } from "@/components/ui/Drawer";
import { StatCard } from "@/components/ui/StatCard";
import { useToast } from "@/components/ui/ToastProvider";

export interface PortalRoleLandingProps {
  expectedRole: Role;
}

export function PortalRoleLanding({ expectedRole }: PortalRoleLandingProps) {
  const router = useRouter();
  const { toast } = useToast();
  const {
    hydrated,
    session,
    pendingRedirect,
    schools,
    activeSchool,
    signOut,
    updateProfileSelf,
    updateSchoolState,
    resetSchoolsState,
  } = useAuth();

  const [profileOpen, setProfileOpen] = useState(false);
  const [profileName, setProfileName] = useState("");
  const [profilePhone, setProfilePhone] = useState("");
  const [selectedSchoolId, setSelectedSchoolId] = useState<string>("sch-1");

  // Enforce Session & Role Boundary Guard
  useEffect(() => {
    if (!hydrated) return;
    if (!session) {
      if (!pendingRedirect) {
        router.replace("/login");
      }
      return;
    }
    if (session.user.role !== expectedRole) {
      router.replace(ROLE_HOME_ROUTE[session.user.role]);
    }
  }, [expectedRole, hydrated, pendingRedirect, router, session]);

  useEffect(() => {
    if (session) {
      setProfileName(session.user.name);
      setProfilePhone(session.user.phone);
      if (session.user.school_id) {
        setSelectedSchoolId(session.user.school_id);
      }
    }
  }, [session]);

  const targetSchool: School | null = useMemo(() => {
    if (!session) return null;
    if (session.user.role === "superadmin") {
      return schools.find((s) => s.id === selectedSchoolId) ?? schools[0] ?? null;
    }
    return activeSchool;
  }, [activeSchool, schools, selectedSchoolId, session]);

  const assignedCampusName = useMemo(() => {
    if (!session) return "—";
    if (session.user.role === "superadmin") return "Platform-Wide";
    if (!session.user.campus_id) return "All Campuses";
    const cmp = activeSchool?.campuses.find(
      (c) => c.id === session.user.campus_id
    );
    return cmp?.name ?? session.user.campus_id;
  }, [activeSchool, session]);

  if (!hydrated || !session || session.user.role !== expectedRole) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-canvas p-6">
        <div className="rounded-xl border border-line bg-surface px-5 py-4 text-[13.5px] font-medium text-ink-2 shadow-sg-xs">
          Verifying Session Boundaries…
        </div>
      </main>
    );
  }

  const roleLabel = ROLE_LABELS[session.user.role];
  const isSuperAdmin = session.user.role === "superadmin";

  const statusTone = (st: School["status"]) => {
    if (st === "Active") return "green";
    if (st === "Grace") return "amber";
    if (st === "Trial") return "blue";
    return "red";
  };

  const handleSaveProfile = () => {
    if (!profileName.trim()) {
      toast("Full Name is required.", "error");
      return;
    }
    updateProfileSelf({
      name: profileName,
      phone: profilePhone,
    });
    setProfileOpen(false);
  };

  const directoryRows: AuthDirectoryEntry[] = isSuperAdmin
    ? AUTH_USERS
    : AUTH_USERS.filter((u) => u.school_id === session.user.school_id);

  const directoryColumns: Column<AuthDirectoryEntry>[] = [
    {
      key: "name",
      header: "Account Holder",
      render: (u) => (
        <div>
          <div className="font-semibold text-ink">{u.name}</div>
          <div className="font-mono text-[11.5px] text-ink-muted">{u.email}</div>
        </div>
      ),
    },
    {
      key: "role",
      header: "Assigned Role",
      render: (u) => <Badge tone="navy">{ROLE_LABELS[u.role]}</Badge>,
    },
    {
      key: "scope",
      header: "Tenant & Campus Scope",
      render: (u) => {
        if (!u.school_id) {
          return <span className="font-medium text-ink">Ilmchain Platform</span>;
        }
        const sch = schools.find((s) => s.id === u.school_id);
        const cmp = sch?.campuses.find((c) => c.id === u.campus_id);
        return (
          <div>
            <div className="font-medium text-ink">{sch?.name ?? u.school_id}</div>
            <div className="text-[11.5px] text-ink-muted">
              {cmp ? cmp.name : "All Campuses"}
            </div>
          </div>
        );
      },
    },
    {
      key: "route",
      header: "Login Route",
      render: (u) => {
        const sch = schools.find((s) => s.id === u.school_id);
        const cmp = sch?.campuses.find((c) => c.id === u.campus_id);
        const href = !sch
          ? "/login"
          : cmp && sch.campuses.length > 1 && u.role === "admin"
          ? `/${sch.slug}/${cmp.slug}/login`
          : `/${sch.slug}/login`;
        return (
          <Link
            href={href}
            className="inline-flex items-center gap-1 font-mono text-[12px] font-semibold text-brand hover:underline"
          >
            <span>{href}</span>
            <ExternalLink className="h-3 w-3" />
          </Link>
        );
      },
    },
  ];

  return (
    <div>
      {/* Top Portal Header */}
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4 rounded-[var(--card-radius)] border border-line bg-surface px-[20px] py-[18px] shadow-sg-xs">
        <div className="flex min-w-0 items-start gap-3.5">
          <div
            aria-hidden="true"
            className="grid h-12 w-12 shrink-0 place-items-center rounded-xl font-display text-[16px] font-extrabold text-white shadow-sg-xs"
            style={{
              backgroundColor: isSuperAdmin
                ? "var(--navy)"
                : activeSchool?.accentColor || "var(--navy)",
            }}
          >
            {getInitials(session.user.name)}
          </div>
          <div className="min-w-0">
            <div className="mb-1 flex flex-wrap items-center gap-2">
              <Badge tone="navy">{roleLabel}</Badge>
              <Badge tone="blue">Session {DEFAULT_SESSION.name}</Badge>
              {activeSchool ? (
                <Badge tone={statusTone(activeSchool.status)}>
                  {activeSchool.status}
                </Badge>
              ) : null}
            </div>
            <h1 className="font-display text-[26px] font-bold tracking-[-0.02em] text-ink">
              {getGreeting()}, {session.user.name}
            </h1>
            <p className="mt-0.5 text-[13px] text-ink-2">
              {isSuperAdmin
                ? "Ilmchain Platform Governance · Authenticated Super Admin Session"
                : `${activeSchool?.name ?? "School"} · ${assignedCampusName} · Return Route ${session.loginOriginPath}`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            id="sg-open-profile-btn"
            onClick={() => setProfileOpen(true)}
          >
            <UserCog className="h-4 w-4" />
            My Profile
          </Button>
          <Button
            variant="danger"
            id="sg-top-logout-btn"
            onClick={() => signOut()}
          >
            <LogOut className="h-4 w-4" />
            Logout
          </Button>
        </div>
      </header>

        {/* 4 Clickable Role & Boundary StatCards */}
        <section className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="Authenticated Role"
            value={roleLabel}
            subtitle={`Route ${ROLE_HOME_ROUTE[session.user.role]}`}
            icon={<UserCheck className="h-4 w-4" />}
            tone="navy"
            onClick={() => setProfileOpen(true)}
          />
          <StatCard
            label="Tenant Scope"
            value={isSuperAdmin ? `${schools.length} Schools` : activeSchool?.slug ?? "—"}
            subtitle={
              isSuperAdmin
                ? "All registered SaaS schools"
                : activeSchool?.name ?? "Locked school_id"
            }
            icon={<Building2 className="h-4 w-4" />}
            tone="blue"
            onClick={() => setProfileOpen(true)}
          />
          <StatCard
            label="Campus Boundary"
            value={
              isSuperAdmin
                ? "All Campuses"
                : assignedCampusName.split("—")[0]?.trim() || assignedCampusName
            }
            subtitle={
              session.user.campus_id
                ? `Locked ID: ${session.user.campus_id}`
                : "Multi-campus read scope"
            }
            icon={<MapPin className="h-4 w-4" />}
            tone="green"
            onClick={() => setProfileOpen(true)}
          />
          <StatCard
            label="Billing & Trial State"
            value={
              isSuperAdmin
                ? "Platform Active"
                : activeSchool?.status ?? "Active"
            }
            subtitle={
              activeSchool
                ? `${formatPKR(activeSchool.monthlyFeePKR)} · Due ${formatDate(
                    activeSchool.nextInvoiceDate
                  )}`
                : `Session ${DEFAULT_SESSION.name}`
            }
            icon={<ShieldCheck className="h-4 w-4" />}
            tone="amber"
            onClick={() => setProfileOpen(true)}
          />
        </section>

        {/* Live Billing, Lockout & Branded Login Accent Sync Controls */}
        {targetSchool ? (
          <section className="mb-6 rounded-xl border border-line bg-surface p-5 shadow-sg-xs">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3.5">
              <div>
                <h2 className="font-display text-[15px] font-semibold tracking-[-0.15px] text-[var(--heading)]">
                  Billing Lockout &amp; Branded Login Sync
                </h2>
                <p className="mt-0.5 text-[12.5px] text-ink-2">
                  Test live Grace Period, Blur Mode Lockout, Force Sign-Out, 15-Day
                  Trial Expiry, and synced Branded Login accent colors.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {isSuperAdmin ? (
                  <select
                    aria-label="Select tenant school to govern"
                    value={targetSchool.id}
                    onChange={(e) => setSelectedSchoolId(e.target.value)}
                    className="h-9 rounded-lg border border-line-2 bg-surface px-3 text-[13px] font-medium text-ink focus:border-brand focus:outline-none"
                  >
                    {schools.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.status})
                      </option>
                    ))}
                  </select>
                ) : null}
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={resetSchoolsState}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset Defaults
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              {/* Billing & Lockout State Triggers */}
              <div>
                <div className="mb-2 text-[12px] font-semibold uppercase tracking-wider text-ink-muted">
                  Subscription &amp; Lockout State ({targetSchool.name})
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant={targetSchool.status === "Active" ? "primary" : "secondary"}
                    onClick={() => {
                      updateSchoolState(targetSchool.id, {
                        status: "Active",
                        trialEndsAt: undefined,
                      });
                      toast(`${targetSchool.name} set to Active.`, "ok");
                    }}
                  >
                    Active
                  </Button>
                  <Button
                    size="sm"
                    variant={targetSchool.status === "Grace" ? "primary" : "secondary"}
                    onClick={() => {
                      updateSchoolState(targetSchool.id, { status: "Grace" });
                      toast(`${targetSchool.name} entered Grace Period.`, "warn");
                    }}
                  >
                    Grace Period
                  </Button>
                  <Button
                    size="sm"
                    variant={
                      targetSchool.status === "Locked" &&
                      targetSchool.lockoutMode === "blur"
                        ? "danger"
                        : "secondary"
                    }
                    onClick={() => {
                      updateSchoolState(targetSchool.id, {
                        status: "Locked",
                        lockoutMode: "blur",
                      });
                      toast(
                        `${targetSchool.name} locked in Blur Mode.`,
                        "warn"
                      );
                    }}
                  >
                    Blur Lockout
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      updateSchoolState(targetSchool.id, {
                        status: "Locked",
                        lockoutMode: "force_signout",
                      });
                    }}
                  >
                    Force Sign-Out
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      updateSchoolState(targetSchool.id, {
                        status: "Trial",
                        trialEndsAt: "2026-12-01",
                      });
                    }}
                  >
                    Expire 15-Day Trial
                  </Button>
                </div>
              </div>

              {/* Branded Login Accent Presets */}
              <div>
                <div className="mb-2 flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-wider text-ink-muted">
                  <Palette className="h-3.5 w-3.5 text-brand" />
                  <span>
                    Branded Login Accent (/{targetSchool.slug}/login)
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {SCHOOL_ACCENT_PRESETS.map((preset) => {
                    const active =
                      targetSchool.accentColor.toLowerCase() ===
                      preset.hex.toLowerCase();
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          updateSchoolState(targetSchool.id, {
                            accentColor: preset.hex,
                          });
                          toast(
                            `${targetSchool.name} accent synced to ${preset.name}.`,
                            "info"
                          );
                        }}
                        className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[12px] font-medium transition-all ${
                          active
                            ? "border-brand bg-brand-soft text-brand"
                            : "border-line bg-surface text-ink-2 hover:border-line-2"
                        }`}
                      >
                        <span
                          className="h-3.5 w-3.5 rounded-full border border-black/15"
                          style={{ backgroundColor: preset.hex }}
                        />
                        {preset.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>
        ) : null}

        {/* Verified Auth Directory & Route Mapping Table */}
        <section className="overflow-hidden rounded-xl border border-line bg-surface shadow-sg-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3.5">
            <div>
              <h2 className="font-display text-[15.5px] font-bold text-ink">
                {isSuperAdmin
                  ? "Platform & Tenant Login Directory"
                  : `${activeSchool?.name ?? "School"} Verified Role Accounts`}
              </h2>
              <p className="text-[12.5px] text-ink-2">
                Unique-email routing resolves role, school_id, and campus_id
                automatically on sign-in.
              </p>
            </div>
            {!isSupabaseConfigured() && (
            <Link
              href="/design-system"
              className="inline-flex h-8 items-center rounded-lg border border-line bg-fill-2 px-3 text-[13px] font-medium text-[var(--btn-text)] hover:bg-fill hover:text-ink"
            >
              M0 / M1 Index
            </Link>
            )}
          </div>
          <DataTable
            columns={directoryColumns}
            data={directoryRows}
            rowKey={(u) => u.id}
            emptyText="No accounts configured for this tenant."
          />
        </section>

      {/* Self-Service My Profile Drawer (Role / School / Campus Strictly Immutable) */}
      <Drawer
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        title="My Profile"
        subtitle="Update your personal contact details. Role, school, and campus boundaries are locked."
        footer={
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <Button
              variant="danger"
              id="sg-profile-logout-btn"
              onClick={() => {
                setProfileOpen(false);
                signOut();
              }}
            >
              <LogOut className="h-3.5 w-3.5" />
              Logout
            </Button>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                onClick={() => setProfileOpen(false)}
              >
                Cancel
              </Button>
              <Button
                variant="primary"
                id="sg-profile-save-btn"
                onClick={handleSaveProfile}
              >
                Save Changes
              </Button>
            </div>
          </div>
        }
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-[var(--btn-text)]">
              Full Name
            </span>
            <input
              id="sg-profile-name"
              type="text"
              value={profileName}
              onChange={(e) => setProfileName(e.target.value)}
              className="sg-modal-input"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-[var(--btn-text)]">
              Phone Number
            </span>
            <input
              id="sg-profile-phone"
              type="tel"
              value={profilePhone}
              onChange={(e) => setProfilePhone(e.target.value)}
              className="sg-modal-input"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-[var(--btn-text)]">
              Email Address (Locked)
            </span>
            <input
              type="email"
              value={session.user.email}
              disabled
              className="sg-modal-input cursor-not-allowed bg-fill-2 text-ink-muted"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-[var(--btn-text)]">
              Assigned Role (Immutable)
            </span>
            <input
              type="text"
              value={roleLabel}
              disabled
              className="sg-modal-input cursor-not-allowed bg-fill-2 text-ink-muted"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-[var(--btn-text)]">
              School Tenant (Immutable)
            </span>
            <input
              type="text"
              value={
                isSuperAdmin
                  ? "Ilmchain Platform"
                  : `${activeSchool?.name ?? ""} (${session.user.school_id})`
              }
              disabled
              className="sg-modal-input cursor-not-allowed bg-fill-2 text-ink-muted"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-[13px] font-medium text-[var(--btn-text)]">
              Campus Boundary (Immutable)
            </span>
            <input
              type="text"
              value={assignedCampusName}
              disabled
              className="sg-modal-input cursor-not-allowed bg-fill-2 text-ink-muted"
            />
          </label>
        </div>
      </Drawer>
    </div>
  );
}
