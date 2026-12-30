"use client";

/** School Admin · Staff. App-only page (owner, 2026-12-26): staff moved out of School Setup. */

import { exportList } from "@/lib/design/exportList";
import { useState } from "react";
import { Icon } from "@/components/design/Icon";
import { AdBadge, AdHead, AdRoleBadge, AdStat, Person, Segx, StatClick } from "@/components/admin/adKit";
import { useAdminUi, useAdminView } from "@/components/admin/adminUi";

export function StaffView() {
  const { open, ui, setUi } = useAdminUi();
  const v = useAdminView();
  const { classes, staff } = v;
  const staffRole = ui.staffRole || "all";
  const [q, setQ] = useState("");
  const activeAdmins = staff.filter((x) => x.role === "School Admin" && x.status === "Active").length;
  const isSelf = (email: string) => email.toLowerCase() === v.email.toLowerCase();
  const teachOf = (id: string, name: string) => classes.filter((c) => (c.teacherId ? c.teacherId === id : c.teacher === name)).map((c) => ({ cls: v.classLabel(c), ct: true }));
  const needle = q.trim().toLowerCase();
  const list = staff.filter((s) => (staffRole === "all" || s.role === staffRole) && (!needle || `${s.name} ${s.email}`.toLowerCase().includes(needle)));
  const count = (role: string) => staff.filter((s) => s.role === role).length;
  const inactive = staff.filter((x) => x.status === "Inactive").length;
  const exportStaff = () =>
    exportList("staff.csv", ["ID", "Name", "Role", "Assignment", "Email", "Status"], list, (s) => [s.id, s.name, s.role, s.assignment, s.email, s.status]);

  return (
    <>
      <AdHead
        school={v.school}
        campus={v.campusName}
        title="Staff"
        sub={`Teachers, accounts and administrators at ${v.campusName}.`}
        actions={
          <>
            <button type="button" className="btn" onClick={exportStaff}>
              <Icon name="download" size={14} />
              Export
            </button>
            <button type="button" className="btn btn-primary" onClick={() => open({ kind: "add-staff" })}>
              <Icon name="user-plus" size={14} />
              Add staff
            </button>
          </>
        }
      />
      <div className="stats ad-kpi-4 mb">
        {(
          [
            ["all", "All staff", staff.length, inactive ? `${inactive} inactive` : "All active"],
            ["Teacher", "Teachers", count("Teacher"), `${classes.filter((c) => c.teacher && c.teacher !== "Unassigned").length} of ${classes.length} sections have a class teacher`],
            ["Accountant", "Accounts", count("Accountant"), "Fees and payroll"],
            ["School Admin", "School admins", count("School Admin"), "Campus management"],
          ] as Array<[string, string, number, string]>
        ).map(([role, label, n, sub]) => (
          <StatClick key={role} title={`Show ${label.toLowerCase()}`} onClick={() => setUi({ staffRole: role })}>
            <AdStat label={label} value={n} sub={sub} />
          </StatClick>
        ))}
      </div>
      <div className="card" id="su-staff">
        <div className="staff-bar">
          <Segx
            cur={staffRole}
            onPick={(x) => setUi({ staffRole: x })}
            opts={[
              ["all", "All", staff.length],
              ["Teacher", "Teachers", count("Teacher")],
              ["Accountant", "Accounts", count("Accountant")],
              ["School Admin", "School Admins", count("School Admin")],
            ]}
          />
          <label className="staff-search">
            <Icon name="search" size={15} />
            <input type="search" placeholder="Search name or email" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search staff" />
          </label>
        </div>
        <div className="table-wrap">
          <table className="table staff-table">
            <thead>
              <tr>
                <th>Staff member</th>
                <th>Role</th>
                <th>Class / duty</th>
                <th>Status</th>
                <th></th>
              </tr>
            </thead>
            <tbody id="staff-body">
              {list.length ? (
                list.map((s) => {
                  const ta = s.role === "Teacher" ? teachOf(s.id, s.name) : [];
                  const deletable = !isSelf(s.email) && !(s.role === "School Admin" && s.status === "Active" && activeAdmins <= 1);
                  return (
                    <tr className="clickable" key={s.id} onClick={() => open({ kind: "edit-staff", id: s.id })}>
                      <td>
                        <Person name={s.name} sub={s.email} />
                      </td>
                      <td>
                        <AdRoleBadge role={s.role} />
                      </td>
                      <td className="sec">
                        {ta.length ? ta.map((x) => x.cls).join(", ") : s.assignment || "—"}
                      </td>
                      <td>
                        <AdBadge t={s.status} kind={s.status === "Active" ? "green" : "gray"} />
                      </td>
                      <td className="r nw">
                        <div className="row-acts">
                          <button
                            className="icon-btn"
                            title="Edit staff member"
                            aria-label={`Edit ${s.name}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              open({ kind: "edit-staff", id: s.id });
                            }}
                          >
                            <Icon name="edit" size={16} />
                          </button>
                          {deletable ? (
                            <button
                              className="icon-btn danger"
                              title="Delete staff member"
                              aria-label={`Delete ${s.name}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                open({ kind: "del-staff", id: s.id });
                              }}
                            >
                              <Icon name="trash" size={16} />
                            </button>
                          ) : (
                            <span className="icon-btn ghost-lock" title="You can’t delete your own account" onClick={(e) => e.stopPropagation()}>
                              <Icon name="lock" size={15} />
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={5}>
                    <div className="empty-row">{needle ? "No staff match your search." : "No staff in this role."}</div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
