"use client";

/**
 * Exact port of design P['gp-staff'] + gsBlocks() (executive-principal-locked.html):
 * KPI stats (the School Admins strip was removed, owner 2026-12-16: Replace is a row action, Assign is in the campus block), filter bar (search, campus, role segx)
 * and one staff table per campus. Overlays: StaffFormDrawer, StaffDeleteModal, ReplaceAdminModal.
 */

import { Select } from "@/components/design/Select";
import React, { useState } from "react";
import { useExecutive, useGpCampuses, type ExecutiveStaffMember, type StaffRoleLabel } from "@/lib/services/executiveStore";
import { Icon } from "@/components/design/Icon";
import { AccountantPayDrawer } from "@/components/executive/AccountantPayDrawer";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { EmptyState, Tween } from "@/components/design/kit";
import { downloadCSV } from "@/lib/utils/format";
import { designToast } from "@/lib/design/toasts";
import { CTONE } from "@/lib/services/executiveCampus";
import { ExportBtn, GpBadge, GpHead, GpStat, Person, RoleBadge, Segx, tblEmpty } from "@/components/executive/gpKit";
import { ReplaceAdminModal, StaffDeleteModal, StaffFormDrawer, useGuard, useReplaceCheck, useStaffDeleteCheck } from "@/components/executive/ExecutiveOverlays";

const GS_ORDER: Record<string, number> = { "School Admin": 0, Accountant: 1, Teacher: 2 };

export function StaffDirectoryView() {
  const { staff, ui, setUi } = useExecutive();
  const { C } = useGpCampuses();
  const guard = useGuard();
  const delCheck = useStaffDeleteCheck();
  const repCheck = useReplaceCheck();
  const [form, setForm] = useState<{ cid: string; id?: string; role?: StaffRoleLabel } | null>(null);
  const [delId, setDelId] = useState<string | null>(null);
  const [repCid, setRepCid] = useState<string | null>(null);
  const [payFor, setPayFor] = useState<{ id: string; name: string; role: string } | null>(null);

  const people = (cid: string) => staff.filter((s) => s.campus_id === cid);
  const adminOf = (cid: string) => people(cid).find((s) => s.role === "School Admin");
  const all = C.flatMap((c) => people(c.id).map((s) => ({ s, c })));
  const n = (r: string) => all.filter((x) => x.s.role === r).length;
  const covered = C.filter((c) => adminOf(c.id)).length;
  const add = (cid: string, role?: StaffRoleLabel) => guard() && setForm({ cid, role });
  const edit = (cid: string, id: string) => guard() && setForm({ cid, id });
  const q = ui.gsQ.trim().toLowerCase();

  const matches = (s: ExecutiveStaffMember) =>
    (ui.gsRole === "all" || s.role === ui.gsRole) && (!q || `${s.name} ${s.email} ${s.classes || s.assignment || ""} ${s.role}`.toLowerCase().includes(q));

  // The sheet holds what is on screen: the chosen campus, role and search (owner, 2026-12-25).
  const exportStaff = () => {
    const rows = all.filter(({ s, c }) => (ui.gsCampus === "all" || c.id === ui.gsCampus) && matches(s));
    if (!rows.length) return designToast("Nothing to export", "warn", "No staff match these filters.");
    const slug = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    const campus = C.find((c) => c.id === ui.gsCampus);
    const file = `staff-directory-${campus ? slug(campus.name) : "all-campuses"}${ui.gsRole === "all" ? "" : `-${slug(ui.gsRole)}s`}.csv`;
    downloadCSV(file, [
      ["Campus", "Name", "Role", "Assignment", "Email", "Phone", "Status"],
      ...rows.map(({ s, c }) => [c.name, s.name, s.role, s.classes || s.assignment || "", s.email, s.phone || "", s.status]),
    ]);
    designToast("Report exported", "ok", `${file} · ${rows.length} row${rows.length === 1 ? "" : "s"}`);
  };

  const blocks = C.filter((c) => ui.gsCampus === "all" || c.id === ui.gsCampus).map((c) => {
    const list = people(c.id);
    const L = list
      .filter(matches)
      .sort((a, b) => (GS_ORDER[a.role] ?? 3) - (GS_ORDER[b.role] ?? 3) || a.name.localeCompare(b.name));
    return (
      <div key={c.id} className="card mb">
        <div className="card-head">
          <div>
            <h3>
              {c.name}
            </h3>
            <p>
              {L.length} of {list.length} staff shown · School Admin {c.head}
            </p>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {adminOf(c.id) ? null : (
              <button type="button" className="btn btn-sm btn-primary" data-write="" onClick={() => add(c.id, "School Admin")}>
                <Icon name="plus" size={13} />
                Assign School Admin
              </button>
            )}
            {/* Database mode: one add button, in the page head (owner, 2026-12-29). */}
            {isSupabaseConfigured() ? null : (
              <button type="button" className="btn btn-sm" data-write="" onClick={() => add(c.id)}>
                <Icon name="user-plus" size={14} />
                Add Staff
              </button>
            )}
          </div>
        </div>
        <div className="table-wrap">
          <table className="table gs-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Role</th>
                <th>Assignment</th>
                <th>Status</th>
                <th className="r">Actions</th>
              </tr>
            </thead>
            <tbody>
              {L.length
                ? L.map((s) => (
                    <tr key={s.id}>
                      <td data-l="Name">
                        <Person name={s.name} sub={s.email} />
                      </td>
                      <td data-l="Role">
                        <RoleBadge role={s.role} />
                      </td>
                      <td className="sm gs-assign" data-l="Assignment">{s.classes || s.assignment || "—"}</td>
                      <td data-l="Status">
                        <GpBadge t={s.status} kind={s.status === "Active" ? "green" : "amber"} />
                      </td>
                      <td className="r nw">
                        <div className="gs-acts">
                          <button type="button" className="btn btn-sm" data-write="" onClick={() => edit(c.id, s.id)}>
                            <Icon name="edit" size={13} />
                            Edit
                          </button>
                          {isSupabaseConfigured() ? (
                            <button type="button" className="btn btn-sm" onClick={() => setPayFor({ id: s.id, name: s.name, role: s.role })}>
                              <Icon name="wallet" size={13} />
                              Salary
                            </button>
                          ) : null}
                          {!isSupabaseConfigured() && s.id === adminOf(c.id)?.id ? (
                            <button type="button" className="btn btn-sm" data-write="" onClick={() => repCheck(c.id) && setRepCid(c.id)}>
                              <Icon name="refresh" size={13} />
                              Replace
                            </button>
                          ) : null}
                          <button type="button" className="btn btn-sm btn-ghost gs-del" data-write="" title="Delete" aria-label={`Delete ${s.name}`} onClick={() => delCheck(s) && setDelId(s.id)}>
                            <Icon name="trash" size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                : tblEmpty(5, list.length ? "No staff match these filters." : "No staff yet — add the campus team.")}
            </tbody>
          </table>
        </div>
      </div>
    );
  });

  return (
    <>
      <GpHead
        title="Staff Directory"
        sub="Every School Admin, Accountant and Teacher across all campuses — add, update or remove anyone."
        actions={
          <>
            <ExportBtn onClick={exportStaff} />
            <button type="button" className="btn btn-primary" data-write="" onClick={() => add(ui.gsCampus !== "all" ? ui.gsCampus : C[0]?.id ?? "")}>
              <Icon name="user-plus" size={15} />
              Add Staff Member
            </button>
          </>
        }
      />
      <div className="stats">
        <GpStat label="Total staff" value={<Tween k="gs-all" val={all.length} />} sub={`Across ${C.length} ${C.length === 1 ? "campus" : "campuses"}`} />
        <GpStat
          label="Campus admins"
          value={`${covered}/${C.length}`}
          sub={covered === C.length ? "Every campus has a School Admin" : `${C.length - covered} campus${C.length - covered === 1 ? "" : "es"} without a School Admin`}
        />
        <GpStat label="Teachers" value={<Tween k="gs-t" val={n("Teacher")} />} sub={`${all.filter((x) => x.s.role === "Teacher" && x.s.status !== "Active").length} on leave`} />
        <GpStat label="Accountants" value={<Tween k="gs-a" val={n("Accountant")} />} sub="Fees and cashier desks" />
      </div>
      {/* Database mode: role pills left, filters right, campus last, below the cards (owner, 2026-12-29). */}
      {isSupabaseConfigured() ? (
        <div className="card mb">
          <div className="cf-bar" style={{ borderBottom: 0 }}>
            <Segx
              opts={[
                ["all", "All Roles"],
                ["School Admin", "School Admins"],
                ["Accountant", "Accountants"],
                ["Teacher", "Teachers"],
              ]}
              cur={ui.gsRole}
              onPick={(v) => setUi({ gsRole: v })}
            />
            <span className="grow" />
            <input type="search" className="input cf-search" value={ui.gsQ} placeholder="Search staff" aria-label="Search staff" onChange={(e) => setUi({ gsQ: e.target.value })} />
            <Select className="input" style={{ width: "auto", height: 34 }} aria-label="Filter by campus" value={ui.gsCampus} onChange={(e) => setUi({ gsCampus: e.target.value })}>
              <option value="all">All Campuses</option>
              {C.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </div>
        </div>
      ) : null}
      {isSupabaseConfigured() ? null : (
        <>
      <div className="gp-sec">
        <span className="h-ic t-blue">
          <Icon name="users" size={14} />
        </span>
        <h2>All Staff</h2>
        <span className="chip">{all.length}</span>
      </div>
      <div className="card gs-bar">
        <label className="gs-search">
          <Icon name="search" size={15} />
          <input type="search" value={ui.gsQ} placeholder="Search staff" aria-label="Search staff" onChange={(e) => setUi({ gsQ: e.target.value })} />
        </label>
        <label className="gs-sel">
          <Select name="gscampus" aria-label="Filter by campus" value={ui.gsCampus} onChange={(e) => setUi({ gsCampus: e.target.value })}>
            <option value="all">All Campuses</option>
            {C.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
        </label>
        <Segx
          opts={[
            ["all", "All Roles"],
            ["School Admin", "School Admins"],
            ["Accountant", "Accountants"],
            ["Teacher", "Teachers"],
          ]}
          cur={ui.gsRole}
          onPick={(v) => setUi({ gsRole: v })}
        />
      </div>
        </>
      )}
      <div id="gs-blocks">
        {blocks.length ? (
          blocks
        ) : (
          <div className="card">
            <EmptyState icon="users" title="No Campus Selected" text="Choose a campus above." />
          </div>
        )}
      </div>
      <StaffFormDrawer open={form !== null} onClose={() => setForm(null)} cid={form?.cid ?? ""} id={form?.id} presetRole={form?.role} onReplace={isSupabaseConfigured() ? () => { const cid = form?.cid ?? ""; setForm(null); if (repCheck(cid)) setRepCid(cid); } : undefined} />
      <StaffDeleteModal open={delId !== null} onClose={() => setDelId(null)} staffId={delId} />
      {isSupabaseConfigured() ? <AccountantPayDrawer staff={payFor} onClose={() => setPayFor(null)} /> : null}
      <ReplaceAdminModal open={repCid !== null} onClose={() => setRepCid(null)} cid={repCid} />
    </>
  );
}
