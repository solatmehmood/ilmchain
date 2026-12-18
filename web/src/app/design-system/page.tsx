"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Building2,
  ExternalLink,
  KeyRound,
  Users,
  Wallet,
  ShieldCheck,
  Palette,
  Plus,
} from "lucide-react";
import {
  BACKGROUND_PRESETS,
  type School,
} from "@/lib/types/domain";
import { DEFAULT_SESSION, MOCK_SCHOOLS } from "@/lib/services/mockData";
import {
  downloadCSV,
  exportPrintPDF,
  formatDate,
  formatPKR,
} from "@/lib/utils/format";
import { Button } from "@/components/ui/Button";
import { Badge } from "@/components/ui/Badge";
import { StatCard } from "@/components/ui/StatCard";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { Drawer } from "@/components/ui/Drawer";
import { Modal } from "@/components/ui/Modal";
import { DatePicker } from "@/components/ui/DatePicker";
import { ExportButtons } from "@/components/ui/ExportButtons";
import { useToast } from "@/components/ui/ToastProvider";

export default function DesignSystemFoundationPage() {
  const { toast } = useToast();
  const [bgColor, setBgColor] = useState("#F4F6F9");
  const [statusFilter, setStatusFilter] = useState<string>("All");
  const [selectedMonth, setSelectedMonth] = useState("2026-12");
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [modalSchool, setModalSchool] = useState<School | null>(null);

  useEffect(() => {
    document.documentElement.style.setProperty("--bg", bgColor);
  }, [bgColor]);

  const filteredSchools = MOCK_SCHOOLS.filter(
    (s) => statusFilter === "All" || s.status === statusFilter
  );

  const totalStudents = MOCK_SCHOOLS.reduce(
    (acc, s) =>
      acc +
      (s.studentsCount ??
        s.campuses.reduce((cAcc, c) => cAcc + c.studentsCount, 0)),
    0
  );
  const totalMRR = MOCK_SCHOOLS.reduce((acc, s) => acc + s.monthlyFeePKR, 0);

  const statusTone = (st: School["status"]) => {
    if (st === "Active") return "green";
    if (st === "Grace") return "amber";
    if (st === "Trial") return "blue";
    return "red";
  };

  const columns: Column<School>[] = [
    {
      key: "name",
      header: "School & Slug",
      render: (s) => (
        <div>
          <div className="font-semibold text-ink">{s.name}</div>
          <div className="font-mono text-[11.5px] text-ink-muted">
            ilmchain.com/{s.slug}
          </div>
        </div>
      ),
    },
    {
      key: "plan",
      header: "Plan",
      render: (s) => <Badge tone="navy">{s.plan}</Badge>,
    },
    {
      key: "campuses",
      header: "Campuses",
      render: (s) => (
        <span className="font-medium text-ink">
          {s.campuses.length} {s.campuses.length === 1 ? "Campus" : "Campuses"}
        </span>
      ),
    },
    {
      key: "fee",
      header: "Monthly Rate",
      render: (s) => (
        <span className="font-semibold tabular-nums">
          {formatPKR(s.monthlyFeePKR)}
        </span>
      ),
    },
    {
      key: "invoice",
      header: "Next Invoice",
      render: (s) => (
        <span className="text-ink-2 tabular-nums">
          {formatDate(s.nextInvoiceDate)}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (s) => <Badge tone={statusTone(s.status)}>{s.status}</Badge>,
    },
  ];

  const handleExportCSV = () => {
    downloadCSV("ilmchain-m0-schools.csv", [
      ["School", "Slug", "Plan", "Campuses", "Monthly Fee (PKR)", "Status"],
      ...filteredSchools.map((s) => [
        s.name,
        s.slug,
        s.plan,
        s.campuses.length,
        s.monthlyFeePKR,
        s.status,
      ]),
    ]);
    toast("Schools CSV Downloaded", "ok");
  };

  const handleExportPDF = () => {
    exportPrintPDF(
      "Ilmchain Tenant Schools",
      `Session ${DEFAULT_SESSION.name} · ${filteredSchools.length} schools`,
      ["School", "Slug", "Plan", "Campuses", "Monthly Rate", "Status"],
      filteredSchools.map((s) => [
        s.name,
        `ilmchain.com/${s.slug}`,
        s.plan,
        s.campuses.length,
        formatPKR(s.monthlyFeePKR),
        s.status,
      ])
    );
  };

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="mb-1 flex items-center gap-2 text-[12px] font-medium text-ink-muted">
            <span>Ilmchain</span>
            <span>/</span>
            <span>Modules M0 &amp; M1 · Design System &amp; Auth Routes</span>
          </div>
          <h1 className="font-display text-[26px] font-bold tracking-tight text-ink">
            Ilmchain Frontend Foundation &amp; Auth Hub
          </h1>
          <p className="mt-1 text-[13.5px] text-ink-2">
            Session {DEFAULT_SESSION.name} ({DEFAULT_SESSION.term}) · Verified UI
            Primitives, Locked Typography &amp; Background-Only Theme Engine.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ExportButtons onCSV={handleExportCSV} onPDF={handleExportPDF} />
          <Button variant="primary" onClick={() => setDrawerOpen(true)}>
            <Plus className="h-4 w-4" />
            Test Drawer
          </Button>
        </div>
      </header>

      {/* Module M1 — Branded Login Portals Quick Launch */}
      <section className="mb-6 rounded-xl border border-line bg-surface p-4 shadow-sg-xs">
        <div className="mb-2.5 flex items-center gap-2 text-[13px] font-semibold text-ink">
          <KeyRound className="h-4 w-4 text-brand" />
          <span>Module M1 — Live Authentication &amp; Branded Login Routes:</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {[
            { label: "Super Admin (/login)", href: "/login" },
            { label: "Beaconwood (/beacons/login)", href: "/beacons/login" },
            {
              label: "Campus 1 DHA (/beacons/campus-1/login)",
              href: "/beacons/campus-1/login",
            },
            {
              label: "Cedar Hill Grace (/cedarhill/login)",
              href: "/cedarhill/login",
            },
            {
              label: "Al-Noor Lockout (/alnoor/login)",
              href: "/alnoor/login",
            },
          ].map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-fill-2 px-3 py-1.5 text-[12.5px] font-semibold text-ink transition-colors hover:border-brand hover:bg-brand-soft hover:text-brand"
            >
              <span>{item.label}</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          ))}
        </div>
      </section>

      {/* Background-Only Color Customization Bar */}
      <section className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-3 shadow-sg-xs">
        <div className="flex items-center gap-2 text-[13px] font-semibold text-ink">
          <Palette className="h-4 w-4 text-brand" />
          <span>Background-Only Theme Lock:</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {BACKGROUND_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setBgColor(p.hex);
                toast(`Background set to ${p.name}`, "info");
              }}
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[12px] font-medium transition-all ${
                bgColor.toLowerCase() === p.hex.toLowerCase()
                  ? "border-brand bg-brand-soft text-brand"
                  : "border-line bg-surface text-ink-2 hover:border-line-2"
              }`}
            >
              <span
                className="h-3.5 w-3.5 rounded-full border border-black/15"
                style={{ backgroundColor: p.hex }}
              />
              {p.name}
            </button>
          ))}
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1 text-[12px] font-medium text-ink-2 hover:border-line-2">
            <span>Custom</span>
            <input
              type="color"
              value={bgColor}
              onChange={(e) => setBgColor(e.target.value)}
              aria-label="Custom background color"
              className="h-4 w-4 cursor-pointer border-0 bg-transparent p-0"
            />
          </label>
        </div>
      </section>

      {/* 4 Clickable KPI Cards */}
      <section className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Registered Schools"
          value={MOCK_SCHOOLS.length}
          subtitle="Click to show all schools"
          icon={<Building2 className="h-4 w-4" />}
          tone="navy"
          onClick={() => setStatusFilter("All")}
        />
        <StatCard
          label="Total Students"
          value={totalStudents.toLocaleString("en-PK")}
          subtitle="Across 5 active campuses"
          icon={<Users className="h-4 w-4" />}
          tone="blue"
          onClick={() => setStatusFilter("Active")}
        />
        <StatCard
          label="Monthly Revenue"
          value={formatPKR(totalMRR)}
          subtitle="Tabular PKR numerals"
          icon={<Wallet className="h-4 w-4" />}
          tone="green"
          onClick={() => setStatusFilter("Grace")}
        />
        <StatCard
          label="15-Day Free Trial"
          value={MOCK_SCHOOLS.filter((s) => s.status === "Trial").length}
          subtitle="Click to filter trial schools"
          icon={<ShieldCheck className="h-4 w-4" />}
          tone="amber"
          onClick={() => setStatusFilter("Trial")}
        />
      </section>

      {/* Center-Aligned DataTable Card */}
      <section className="overflow-hidden rounded-xl border border-line bg-surface shadow-sg-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {["All", "Active", "Grace", "Trial"].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-lg px-3 py-1.5 text-[12.5px] font-semibold transition-colors ${
                  statusFilter === st
                    ? "bg-navy text-white"
                    : "bg-fill-2 text-ink-2 hover:bg-fill hover:text-ink"
                }`}
              >
                {st}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <DatePicker
              mode="month"
              value={selectedMonth}
              onChange={setSelectedMonth}
              ariaLabel="Select billing month"
            />
          </div>
        </div>

        <DataTable
          columns={columns}
          data={filteredSchools}
          rowKey={(s) => s.id}
          onRowClick={(s) => setModalSchool(s)}
          emptyText="No schools match the selected billing status."
        />
      </section>

      {/* Test Drawer (42px Uniform Input Parity) */}
      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Unified 42px Drawer Form"
        subtitle="Verifying responsive 2-column desktop / 1-column mobile form alignment."
        footer={
          <>
            <Button variant="secondary" onClick={() => setDrawerOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setDrawerOpen(false);
                toast("Form Validated Successfully", "ok", "All 42px fields aligned.");
              }}
            >
              Save Changes
            </Button>
          </>
        }
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5">
            <span className="text-[12.5px] font-semibold text-ink">School Name</span>
            <input
              type="text"
              defaultValue="Beaconwood Academy"
              className="sg-modal-input"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-[12.5px] font-semibold text-ink">Principal Email</span>
            <input
              type="email"
              defaultValue="principal@beacons.edu"
              className="sg-modal-input"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-[12.5px] font-semibold text-ink">Billing Date</span>
            <input
              type="date"
              defaultValue="2026-12-08"
              className="sg-modal-input"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-[12.5px] font-semibold text-ink">Academic Session</span>
            <select defaultValue="2026–27" className="sg-modal-input">
              <option value="2026–27">2026–27 (Default)</option>
              <option value="2025–26">2025–26</option>
              <option value="2027–28">2027–28</option>
            </select>
          </label>
        </div>
      </Drawer>

      {/* School Quick Inspect Modal */}
      <Modal
        open={Boolean(modalSchool)}
        onClose={() => setModalSchool(null)}
        title={modalSchool?.name ?? ""}
        subtitle={
          modalSchool
            ? `ilmchain.com/${modalSchool.slug}/login · ${modalSchool.city}, ${modalSchool.country}`
            : undefined
        }
        footer={
          <Button variant="primary" onClick={() => setModalSchool(null)}>
            Close
          </Button>
        }
      >
        {modalSchool ? (
          <div className="space-y-3 text-[13.5px]">
            <div className="flex flex-wrap gap-2">
              <Badge tone={statusTone(modalSchool.status)}>
                {modalSchool.status}
              </Badge>
              <Badge tone="navy">{modalSchool.plan} Plan</Badge>
              <Badge tone="gray">
                {formatPKR(modalSchool.monthlyFeePKR)} / mo
              </Badge>
            </div>
            <p className="text-ink-2">
              <strong>Enabled Roles:</strong> School Admin, Teacher
              {modalSchool.enabledRoles.group ? ", School Owner" : ""}
              {modalSchool.enabledRoles.accountant ? ", Accountant" : " (Fee fallback to School Admin)"}
              {modalSchool.enabledRoles.parent ? ", Parent / Student" : ""}
            </p>
          </div>
        ) : null}
      </Modal>
    </main>
  );
}
