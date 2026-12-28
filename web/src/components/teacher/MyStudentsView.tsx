"use client";

import React, { useMemo, useState } from "react";
import { Eye, Phone, Search } from "lucide-react";
import type { Student } from "@/lib/types/domain";
import { useTeacher } from "@/lib/services/teacherStore";
import { useTcView } from "@/components/teacher/tcUi";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { Drawer } from "@/components/ui/Drawer";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";

export function MyStudentsView() {
  const { students, examMarks } = useTeacher();
  const v = useTcView();
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Student | null>(null);
  const pctText = (s: Student) => {
    const pct = v.attSummary({ ...s, cls: s.className }).pct;
    return pct == null ? "—" : `${pct.toFixed(1)}%`;
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sorted = [...students].sort((a, b) => a.className.localeCompare(b.className) || Number(a.roll) - Number(b.roll));
    if (!q) return sorted;
    return sorted.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.id.toLowerCase().includes(q) ||
        s.guardianName.toLowerCase().includes(q)
    );
  }, [query, students]);

  const columns: Column<Student>[] = [
    {
      key: "roll",
      header: "Roll",
      render: (s) => <span className="font-mono font-semibold text-ink">#{s.roll}</span>,
    },
    {
      key: "name",
      header: "Student",
      render: (s) => (
        <div>
          <div className="font-semibold text-ink">{s.name}</div>
          <div className="font-mono text-[11.5px] text-ink-muted">{s.id}</div>
        </div>
      ),
    },
    {
      key: "cls",
      header: "Class",
      render: (s) => <Badge tone="navy">{s.className}</Badge>,
    },
    {
      key: "att",
      header: "Attendance",
      render: (s) => (
        <Badge tone={(v.attSummary({ ...s, cls: s.className }).pct ?? 0) >= 90 ? "green" : "amber"}>
          {pctText(s)}
        </Badge>
      ),
    },
    {
      key: "guardian",
      header: "Guardian",
      render: (s) => (
        <div>
          <div className="text-[13px] font-medium text-ink">{s.guardianName}</div>
          <div className="font-mono text-[11px] text-ink-muted">{s.guardianPhone}</div>
        </div>
      ),
    },
    {
      key: "view",
      header: "Profile",
      render: (s) => (
        <Button size="sm" variant="secondary" onClick={() => setSelected(s)}>
          <Eye className="h-3.5 w-3.5" />
          View
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-[18px]">
      <div className="pb-[4px]">
        <Breadcrumbs items={[v.school || "School", v.campusName || "Campus", "Teacher"]} />
        <h1 className="font-display text-[26px] font-bold leading-[1.2] tracking-[-0.02em] text-ink">
          My Students
        </h1>
        <p className="mt-[6px] max-w-[760px] text-[14px] leading-[21px] text-[var(--text-2)]">
          Students assigned to your homeroom and teaching classes.
        </p>
      </div>

      <div className="rounded-[var(--card-radius)] border border-line bg-surface px-4 py-[14px] shadow-sg-xs">
        <div className="relative max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search…"
            className="h-9 w-full rounded-lg border border-line-2 bg-fill-2 !pl-9 pr-3 text-[13px] text-ink focus:border-brand focus:bg-surface focus:outline-none"
          />
        </div>
      </div>

      <section className="rounded-[var(--card-radius)] border border-line bg-surface px-[20px] py-[18px] shadow-sg-xs">
        <DataTable columns={columns} data={filtered} rowKey={(s) => s.id} />
      </section>

      <Drawer
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.name ?? "Student Profile"}
        subtitle={
          selected
            ? `${selected.id} · ${selected.className} · Roll #${selected.roll}`
            : undefined
        }
        footer={
          <Button variant="secondary" onClick={() => setSelected(null)}>
            Close
          </Button>
        }
      >
        {selected ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-line bg-fill-2 p-3.5 text-center">
                <div className="text-[11.5px] font-semibold text-ink-muted">
                  Attendance
                </div>
                <div className="mt-1 font-mono text-[18px] font-bold text-emerald-700">
                  {pctText(selected)}
                </div>
              </div>
              <div className="rounded-xl border border-line bg-fill-2 p-3.5 text-center">
                <div className="text-[11.5px] font-semibold text-ink-muted">
                  Latest Exam Score
                </div>
                <div className="mt-1 font-mono text-[18px] font-bold text-navy">
                  {examMarks[selected.id] != null ? `${examMarks[selected.id]} / 100` : "—"}
                </div>
              </div>
            </div>
            <div className="rounded-xl border border-line bg-fill-2 p-4 text-[13px]">
              <div className="mb-1.5 font-semibold text-ink">
                Guardian Contact
              </div>
              <div className="text-ink-2">{selected.guardianName}</div>
              <div className="mt-1 inline-flex items-center gap-1.5 font-mono text-[12.5px] text-brand">
                <Phone className="h-3.5 w-3.5" />
                <span>{selected.guardianPhone}</span>
              </div>
            </div>
          </div>
        ) : null}
      </Drawer>
    </div>
  );
}
