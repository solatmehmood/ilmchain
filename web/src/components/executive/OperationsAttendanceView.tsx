"use client";

/**
 * Exact port of design P['gp-ops'] (executive-principal-locked.html): attendance + issue
 * and issues, split into Students / Staff / Issues tabs (owner-approved 2026-12-16). The Issues tab holds
 * the chart and the Issues Center with tabs, filters and the School Owner reply drawer (sgOpenIssueDetail).
 */

import { Select } from "@/components/design/Select";
import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth/AuthProvider";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { issueRef } from "@/lib/utils/issueRef";
import { useExecutive, useGpCampuses } from "@/lib/services/executiveStore";
import { Icon } from "@/components/design/Icon";
import { SearchSelect } from "@/components/design/SearchSelect";
import { CalendarFilter, Chart } from "@/components/design/kit";
import { SER, colChart, fdate, tipAttr, tipHTML } from "@/lib/design/charts";
import { getAppToday } from "@/lib/services/authService";
import { designToast } from "@/lib/design/toasts";
import { downloadCSV } from "@/lib/utils/format";
import { cvToday, pctOf } from "@/lib/services/executiveCampus";
import {
  STAFF_ATT_KIND,
  STAFF_ATT_LABEL,
  summarizeStaffAtt,
  useStaffAttendance,
  type StaffAttStatus,
} from "@/lib/services/staffAttendance";
import { GpBadge, GpHead, GpStat, Person, RoleBadge, Segx } from "@/components/executive/gpKit";
import { AttendanceLive } from "@/components/executive/AttendanceLive";
import { IssueDetailDrawer, useGuard } from "@/components/executive/ExecutiveOverlays";
import { shortName } from "@/components/executive/ExecutiveOverview";

const STAFF_RX = /teacher|staff|admin|accountant|faculty/i;

/** Database mode shows attendance lists only; issues live on Complaints And Feedback (owner, 2026-12-25). The demo keeps the design. */
export function OperationsAttendanceView() {
  return isSupabaseConfigured() ? <AttendanceLive /> : <DesignOperationsView />;
}

function DesignOperationsView() {
  const router = useRouter();
  const { activeSchool } = useAuth();
  const { ui, setUi, issues, staff } = useExecutive();
  const { C, V } = useGpCampuses();
  const guard = useGuard();
  const [open, setOpen] = useState<{ id: string; toExec: boolean } | null>(null);
  const [staffDate, setStaffDate] = useState(() => getAppToday());
  const [staffRole, setStaffRole] = useState("all");
  const { marks: staffMarks, saveDayMarks } = useStaffAttendance(staffDate, staff);
  const fCamp = ui.gpOpsCamp || "all", fStat = ui.gpOpsStat || "all", fTab = ui.gpOpsTab || "all", fQ = (ui.gpOpsQ || "").trim().toLowerCase();
  const items = C.map((c, i) => ({ c, v: V[i]! })).filter((x) => fCamp === "all" || x.c.id === fCamp);
  const scopedStaff = staff.filter(
    (s) => (fCamp === "all" || s.campus_id === fCamp) && (staffRole === "all" || s.role === staffRole)
  );
  const allStaffSummary = summarizeStaffAtt(
    staff.filter((s) => fCamp === "all" || s.campus_id === fCamp).map((s) => s.id),
    staffMarks
  );
  const updateStaffStatus = (staffId: string, campusId: string, staffName: string, status: StaffAttStatus) => {
    if (!guard()) return;
    const prev = staffMarks[staffId];
    void saveDayMarks(staffDate, { [staffId]: { ...prev, status } }, { [staffId]: campusId }).then((ok) => {
      if (ok) designToast("Staff attendance updated", "ok", `${staffName} marked ${STAFF_ATT_LABEL[status]} for ${fdate(staffDate)}.`);
    });
  };
  const exportStaffCsv = () => {
    downloadCSV(`ilmchain-staff-attendance-${staffDate}.csv`, [
      ["Date", "Campus", "Staff Name", "Role", "Assignment", "Status", "Remark"],
      ...scopedStaff.map((s) => {
        const entry = staffMarks[s.id];
        return [
          staffDate,
          s.campusName,
          s.name,
          s.role,
          s.assignment || "",
          entry?.status ? STAFF_ATT_LABEL[entry.status] : "Unmarked",
          entry?.note || "",
        ];
      }),
    ]);
    designToast("Staff attendance exported", "ok", `ilmchain-staff-attendance-${staffDate}.csv · ${scopedStaff.length} rows`);
  };
  const schoolName = activeSchool?.name ?? "your school";
  const replyOf = (id: string) => issues.find((x) => x.id === id)?.response || "";

  const rawIssues = items.flatMap((x) =>
    x.v.complaints.map((k, idx) => {
      const isStaff = STAFF_RX.test(String(k.source || "Parent"));
      return { ...k, cid: x.c.id, campus: x.c.name, sourceLabel: isStaff ? "Staff / Teacher" : "Student / Parent", isStaff, toExec: !isSupabaseConfigured() && idx === 0, reply: replyOf(k.id) };
    })
  );
  const cntAll = rawIssues.length;
  const cntStu = rawIssues.filter((k) => !k.isStaff).length;
  const cntStaff = rawIssues.filter((k) => k.isStaff).length;
  const cntExec = rawIssues.filter((k) => k.toExec).length;
  const allIssues = rawIssues.filter(
    (k) =>
      (fTab === "all" || (fTab === "student" ? !k.isStaff : fTab === "staff" ? k.isStaff : k.toExec)) &&
      (fStat === "all" || (fStat === "open" ? k.status !== "Resolved" : k.status === fStat)) &&
      (!fQ || `${k.id} ${k.campus} ${k.subject || ""} ${k.sourceLabel}`.toLowerCase().includes(fQ))
  );
  const pres = items.reduce((a, x) => a + x.v.att.present, 0), mk = items.reduce((a, x) => a + x.v.att.marked, 0);
  const opsShort = items.map((x) => shortName(x.c.name));
  const openByC = items.map((x) => x.v.complaints.filter((k) => k.status !== "Resolved").length);
  const resByC = items.map((x) => x.v.complaints.filter((k) => k.status === "Resolved").length);
  const execOpen = rawIssues.filter((k) => k.toExec && k.status !== "Resolved").length;
  const openStu = rawIssues.filter((k) => !k.isStaff && k.status !== "Resolved").length;
  const filtered = fTab !== "all" || fCamp !== "all" || fStat !== "all" || !!fQ;
  const view = ui.gpOpsView === "staff" || ui.gpOpsView === "issues" ? ui.gpOpsView : "students";
  const openCnt = rawIssues.filter((k) => k.status !== "Resolved").length;
  const TABS: Array<[string, string]> = [
    ["all", `All Issues (${cntAll})`],
    ["student", `Students / Parents (${cntStu})`],
    ["staff", `Staff / Teachers (${cntStaff})`],
    ...(isSupabaseConfigured() ? [] : ([["exec", `To Executive (${cntExec})`]] as Array<[string, string]>)),
  ];

  return (
    <>
      <GpHead
        title="Attendance And Issues"
        sub={`Monitor daily student & staff attendance and resolve student, parent, and staff issues across ${schoolName}.`}
        actions={
          <button type="button" className="btn" onClick={() => router.push("/owner")}>
            Back To Overview
          </button>
        }
      />
      <div className="mb" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
        <Segx
          opts={[
            ["students", "Students"],
            ["staff", "Staff"],
            ["issues", `Issues (${openCnt})`],
          ]}
          cur={view}
          onPick={(x) => setUi({ gpOpsView: x })}
        />
        <SearchSelect
          compact
          opts={[["all", "All Campuses"], ...C.map((c) => [c.id, c.name] as [string, string])]}
          value={fCamp}
          onChange={(val) => setUi({ gpOpsCamp: val })}
          aria-label="Filter by campus"
        />
      </div>
      {view === "students" ? (
        <>
          <div className="stats">
            <GpStat label="Attendance today" value={mk ? pctOf(pres, mk, 1) + "%" : "—"} sub={`${pres} of ${mk} students present`} />
          </div>
      <div className="card mb">
        <div className="card-head">
          <div>
            <h3>
              <span className="h-ic t-blue">
                <Icon name="check" size={15} />
              </span>
              Term Attendance By Campus
            </h3>
            <p>Target benchmark = 90%</p>
          </div>
        </div>
        <div className="card-body">
          <div className="gp-bars">
            {items.map((x, i) => {
              const p = x.v.att.term, t = cvToday(x.v);
              return (
                <div
                  key={x.c.id}
                  className="gp-bar-row"
                  data-tip={tipHTML(x.c.name, [
                    ["", "Term attendance", p != null ? p + "%" : "—"],
                    ["", "Today", t != null ? t + "%" : "Not marked"],
                  ])}
                >
                  <span className="gb-l">{opsShort[i]}</span>
                  <span className="gb-track">
                    <span className={`gb-fill ${p != null && p < 90 ? "warn" : ""}`} style={{ width: `${p || 0}%` }} />
                    <i className="gb-target" style={{ left: "90%" }} />
                  </span>
                  <b className="gb-v">{p != null ? p + "%" : "—"}</b>
                </div>
              );
            })}
          </div>
        </div>
      </div>
        </>
      ) : view === "staff" ? (
        <>
          <div className="stats">
            <GpStat
              label="Staff attendance"
              value={allStaffSummary.ratePct !== null ? `${allStaffSummary.ratePct}%` : "—"}
              sub={`${allStaffSummary.present + allStaffSummary.late} of ${allStaffSummary.total} on duty · ${allStaffSummary.leave} leave · ${allStaffSummary.absent} absent`}
            />
          </div>
      <div className="card mb">
        <div className="card-head" style={{ flexWrap: "wrap", gap: 10 }}>
          <div>
            <h3>
              <span className="h-ic t-navy">
                <Icon name="users" size={15} />
              </span>
              Staff Attendance Across Campuses
            </h3>
            <p>
              Daily staff register for {fdate(staffDate)} · {allStaffSummary.present} present, {allStaffSummary.late} late, {allStaffSummary.leave} on leave, {allStaffSummary.absent} absent
            </p>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <CalendarFilter
              type="date"
              value={staffDate}
              max={getAppToday()}
              clearable={false}
              minWidth={168}
              ariaLabel="Staff attendance date"
              onChange={(val) => val && setStaffDate(val)}
            />
            <Select
              className="input"
              style={{ width: "auto", height: 34 }}
              value={staffRole}
              onChange={(e) => setStaffRole(e.target.value)}
              aria-label="Filter staff attendance by role"
            >
              <option value="all">All Roles</option>
              <option value="School Admin">School Admin</option>
              <option value="Accountant">Accountant</option>
              <option value="Teacher">Teacher</option>
            </Select>
            <button type="button" className="btn btn-sm" onClick={exportStaffCsv}>
              <Icon name="download" size={13} />
              Export
            </button>
          </div>
        </div>
        <div className="card-body" style={{ borderBottom: "1px solid var(--border)" }}>
          <div className="gp-bars">
            {items.map((x, idx) => {
              const cStaffIds = staff.filter((s) => s.campus_id === x.c.id).map((s) => s.id);
              const sum = summarizeStaffAtt(cStaffIds, staffMarks);
              const p = sum.ratePct;
              return (
                <div
                  key={x.c.id}
                  className="gp-bar-row"
                  data-tip={tipHTML(`${x.c.name} · Staff Attendance`, [
                    ["var(--emerald)", "Present", String(sum.present)],
                    ["var(--amber)", "Late", String(sum.late)],
                    ["var(--blue)", "On Leave", String(sum.leave)],
                    ["var(--rose)", "Absent", String(sum.absent)],
                  ])}
                >
                  <span className="gb-l">{opsShort[idx]}</span>
                  <span className="gb-track">
                    <span className={`gb-fill ${p != null && p < 90 ? "warn" : ""}`} style={{ width: `${p ?? 0}%` }} />
                    <i className="gb-target" style={{ left: "95%" }} />
                  </span>
                  <b className="gb-v">{p != null ? `${p}%` : "—"}</b>
                </div>
              );
            })}
          </div>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Staff Member</th>
                <th>Campus</th>
                <th>Role</th>
                <th>Assignment</th>
                <th>Status ({fdate(staffDate)})</th>
                <th>Remark</th>
              </tr>
            </thead>
            <tbody>
              {scopedStaff.length ? (
                scopedStaff.map((s) => {
                  const entry = staffMarks[s.id];
                  const st = entry?.status;
                  return (
                    <tr key={s.id}>
                      <td>
                        <Person name={s.name} sub={s.email} />
                      </td>
                      <td className="strong nw">{s.campusName}</td>
                      <td>
                        <RoleBadge role={s.role} />
                      </td>
                      <td className="sm">{s.assignment || "—"}</td>
                      <td>
                        {isSupabaseConfigured() ? (st ? <GpBadge t={STAFF_ATT_LABEL[st]} kind={STAFF_ATT_KIND[st]} /> : <span className="sm muted">Not marked</span>) : (
                        <div className="att-btns" role="radiogroup" aria-label={`Staff attendance for ${s.name}`}>
                          {(["P", "A", "L", "Lv"] as StaffAttStatus[]).map((mk) => (
                            <button
                              type="button"
                              key={mk}
                              className={`${mk} ${st === mk ? "on" : ""}`}
                              aria-pressed={st === mk}
                              onClick={() => updateStaffStatus(s.id, s.campus_id, s.name, mk)}
                            >
                              {STAFF_ATT_LABEL[mk]}
                            </button>
                          ))}
                        </div>
                        )}
                      </td>
                      <td className="sm muted">
                        {entry?.note ? (
                          entry.note
                        ) : st ? (
                          <GpBadge t={STAFF_ATT_LABEL[st]} kind={STAFF_ATT_KIND[st]} />
                        ) : (
                          "Unmarked"
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={6} className="empty-row">
                    No staff members match the selected filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

        </>
      ) : (
        <>
          <div className="stats">
            <GpStat label="Open issues" value={openCnt} sub={isSupabaseConfigured() ? `${openStu} student/parent · ${openCnt - openStu} staff` : `${cntStu} student/parent · ${cntStaff} staff · ${execOpen} to Executive`} />
            <GpStat label="Resolved issues" value={rawIssues.filter((k) => k.status === "Resolved").length} sub="Closed this term" />
          </div>
      <div className="card mb">
        <div className="card-head">
          <div>
            <h3>
              <span className="h-ic t-red">
                <Icon name="alert" size={15} />
              </span>
              Issues By Campus (Open vs. Resolved)
            </h3>
            <p>Student, parent And staff issue volume per campus</p>
          </div>
          <div className="ch-legend">
            <span>
              <i style={{ background: SER.b }} />
              Open
            </span>
            <span>
              <i style={{ background: SER.a }} />
              Resolved
            </span>
          </div>
        </div>
        <div className="card-body">
          <div style={{ maxWidth: 640, margin: "0 auto" }}>
            <Chart
              svg={colChart({
                h: 180,
                labels: opsShort,
                series: [
                  { name: "Open", color: SER.b, data: openByC },
                  { name: "Resolved", color: SER.a, data: resByC },
                ],
                stacked: true,
                int: true,
                tickFmt: (v) => String(Math.round(v)),
                tips: (i) => tipAttr(items[i]!.c.name, [[SER.b, "Open", String(openByC[i])], [SER.a, "Resolved", String(resByC[i])]]),
                aria: "Open and resolved issues by campus",
              })}
            />
          </div>
        </div>
      </div>
      <div className="card">
        <div className="card-head" style={{ flexWrap: "wrap", gap: 12 }}>
          <div>
            <h3>
              <span className="h-ic t-red">
                <Icon name="inbox" size={15} />
              </span>
              Issues Center — Students, Parents And Staff
            </h3>
            <p>Review and respond directly to campus issues and School Owner escalations</p>
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {TABS.map(([k, lbl]) => (
              <button key={k} type="button" className={`btn btn-sm ${fTab === k ? "btn-primary" : ""}`} onClick={() => setUi({ gpOpsTab: k })}>
                {lbl}
              </button>
            ))}
          </div>
        </div>
        <div className="toolbar" style={{ flexWrap: "wrap", gap: 10, borderBottom: "1px solid var(--border)" }}>
          <div className="search" style={{ flex: 1, minWidth: 190 }}>
            <Icon name="search" size={15} />
            <input type="search" placeholder="Search issues" value={ui.gpOpsQ} onChange={(e) => setUi({ gpOpsQ: e.target.value })} aria-label="Search issues" />
          </div>
          <SearchSelect
            compact
            opts={[
              ["all", "All Statuses"],
              ["open", "Open And In Review"],
              ["In Review", "In Review Only"],
              ["Resolved", "Resolved Only"],
            ]}
            value={fStat}
            onChange={(val) => setUi({ gpOpsStat: val })}
            aria-label="Filter issue status"
          />
          {filtered ? (
            <button type="button" className="btn btn-sm" onClick={() => setUi({ gpOpsTab: "all", gpOpsCamp: "all", gpOpsStat: "all", gpOpsQ: "" })}>
              Reset
            </button>
          ) : null}
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>ID And Date</th>
                <th>Campus</th>
                <th>Reported By</th>
                <th>Issue Details And School Owner Reply</th>
                <th>Status</th>
                <th className="r">Action</th>
              </tr>
            </thead>
            <tbody>
              {allIssues.length ? (
                allIssues.map((k) => (
                  <tr key={k.id} className="clickable" onClick={() => setOpen({ id: k.id, toExec: k.toExec })}>
                    <td className="nw">
                      <div className="mono strong">{issueRef(k.id)}</div>
                      <div className="sm muted">{fdate(k.date || getAppToday())}</div>
                    </td>
                    <td className="strong nw">{k.campus}</td>
                    <td className="nw">
                      <span className={`pill ${k.isStaff ? "st-Grace" : "st-Active"}`} style={{ height: 22, fontSize: 11 }}>
                        {k.sourceLabel}
                      </span>
                    </td>
                    <td>
                      <div className="strong">
                        {k.subject}
                        {k.toExec ? (
                          <>
                            {" "}
                            <span className="pill st-Locked" style={{ height: 19, fontSize: 10, marginLeft: 5 }}>
                              To Executive
                            </span>
                          </>
                        ) : null}
                      </div>
                      {k.reply ? (
                        <div style={{ marginTop: 6, padding: "7px 10px", borderRadius: 8, background: "var(--blue-soft)", borderLeft: "3px solid var(--blue)", fontSize: "12.5px", color: "var(--navy)" }}>
                          <strong>School Owner Reply:</strong> {k.reply}
                        </div>
                      ) : null}
                    </td>
                    <td>
                      <GpBadge t={k.status} kind={k.status === "Resolved" ? "green" : k.status === "In Review" ? "blue" : "amber"} />
                    </td>
                    <td className="r nw">
                      <button
                        type="button"
                        className={`btn btn-sm ${k.status === "Resolved" ? "" : "btn-primary"}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpen({ id: k.id, toExec: k.toExec });
                        }}
                      >
                        {k.reply ? "View / Reply" : "Open Issue"}
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="empty-row">
                    No issues match the selected filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
        </>
      )}
      <IssueDetailDrawer open={open !== null} onClose={() => setOpen(null)} issueId={open?.id ?? null} toExec={open?.toExec} />
    </>
  );
}
