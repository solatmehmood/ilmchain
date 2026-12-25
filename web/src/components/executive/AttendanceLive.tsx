"use client";

/* Database mode (owner, 2026-12-25): who was present, student by student and staff member by staff member. */

import React, { useEffect, useState } from "react";
import { useExecutive, useGpCampuses } from "@/lib/services/executiveStore";
import { CalendarFilter, EmptyState } from "@/components/design/kit";
import { Icon } from "@/components/design/Icon";
import { classRank } from "@/components/executive/CampusSelectorView";
import { GpBadge, GpHead, GpStat, Person, RoleBadge, Segx, tblEmpty } from "@/components/executive/gpKit";
import { fdate } from "@/lib/design/charts";
import { designToast } from "@/lib/design/toasts";
import { downloadCSV } from "@/lib/utils/format";
import { getAppToday } from "@/lib/services/authService";
import { STAFF_ATT_KIND, STAFF_ATT_LABEL, useStaffAttendance } from "@/lib/services/staffAttendance";
import { toDbId } from "@/lib/supabase/idMap";

type Student = { id: string; campus_id: string; admission_no: string; full_name: string; class_name: string; status: string | null; present: number; marked: number };
const KIND: Record<string, string> = { Present: "green", Late: "amber", Absent: "red", Leave: "blue" };
const PAGE_SIZE = 25;
const NONE = "Not marked";
const pct = (n: number, of: number) => (of ? Math.round((n / of) * 100) + "%" : "—");

function useStudents(campusId: string, date: string) {
  const [state, setState] = useState<{ key: string; list: Student[] | null; error: string }>({ key: "", list: null, error: "" });
  const key = `${campusId}|${date}`;
  useEffect(() => {
    let on = true;
    const campus = campusId === "all" ? "" : `&campusId=${encodeURIComponent(toDbId(campusId) ?? campusId)}`;
    fetch(`/api/executive/attendance?date=${date}${campus}`, { credentials: "same-origin" })
      .then(async (r) => {
        const j = (await r.json().catch(() => null)) as { ok?: boolean; error?: string; students?: Student[] } | null;
        if (!r.ok || !j?.ok) throw new Error(j?.error ?? "Could not load attendance.");
        if (on) setState({ key, list: j.students ?? [], error: "" });
      })
      .catch((e: unknown) => on && setState({ key, list: null, error: e instanceof Error ? e.message : "Could not load attendance." }));
    return () => {
      on = false;
    };
  }, [campusId, date, key]);
  return state.key === key ? state : { key, list: null, error: "" };
}

function Totals({ rows }: { rows: Array<string | null> }) {
  const n = (s: string | null) => rows.filter((r) => r === s).length;
  const present = n("Present") + n("Late");
  const marked = present + n("Absent") + n("Leave");
  return (
    <div className="stats">
      <GpStat label="Attendance" value={pct(present, marked)} sub={marked ? `${present} present of ${marked} marked` : "Nothing marked for this day"} />
      <GpStat label="Present" value={present} sub={`${n("Late")} of them late`} />
      <GpStat label="Absent" value={n("Absent")} sub={n("Leave") ? `${n("Leave")} on leave` : "Marked absent"} />
      <GpStat label={NONE} value={n(null)} sub={`of ${rows.length}`} />
    </div>
  );
}

function Bar({ q, onQ, status, onStatus, statuses, count, children }: { q: string; onQ: (v: string) => void; status: string; onStatus: (v: string) => void; statuses: string[]; count: string; children?: React.ReactNode }) {
  return (
    <div className="cf-bar">
      <input type="search" className="input cf-search" placeholder="Search name" value={q} onChange={(e) => onQ(e.target.value)} aria-label="Search by name" />
      <select className="input" style={{ width: "auto", height: 34 }} value={status} onChange={(e) => onStatus(e.target.value)} aria-label="Filter by status">
        <option value="all">All Statuses</option>
        {statuses.map((s) => (
          <option key={s}>{s}</option>
        ))}
      </select>
      <span className="grow" />
      <span className="sm muted">{count}</span>
      {children}
    </div>
  );
}

const More = ({ left, onMore }: { left: number; onMore: () => void }) =>
  left > 0 ? (
    <div className="stu-more">
      <button type="button" className="btn btn-sm" onClick={onMore}>
        Show More ({left} left)
      </button>
    </div>
  ) : null;

function StudentsTab({ campus, date }: { campus: string; date: string }) {
  const { setUi } = useExecutive();
  const { C } = useGpCampuses();
  const { list, error } = useStudents(campus, date);
  const [cls, setCls] = useState("all");
  const [status, setStatus] = useState("all");
  const [q, setQ] = useState("");
  const [shown, setShown] = useState(PAGE_SIZE);
  useEffect(() => setCls("all"), [campus]);
  useEffect(() => setShown(PAGE_SIZE), [campus, date, cls, status, q]);
  if (error) return <EmptyState icon="alert" title="Could Not Load Attendance" text={error} />;
  if (!list) return <div className="empty-row">Loading attendance…</div>;

  if (campus === "all") {
    return (
      <>
        <Totals rows={list.map((s) => s.status)} />
        <div className="card">
          <div className="table-wrap">
            <table className="table stu-table">
              <thead>
                <tr>
                  <th>Campus</th>
                  <th>Attendance</th>
                  <th>Present</th>
                  <th>Absent</th>
                  <th>{NONE}</th>
                </tr>
              </thead>
              <tbody>
                {C.map((c) => {
                  const rows = list.filter((s) => s.campus_id === toDbId(c.id));
                  const absent = rows.filter((s) => s.status === "Absent").length;
                  const open = rows.filter((s) => !s.status).length;
                  const present = rows.length - absent - open;
                  return (
                    <tr key={c.id} className="clickable" onClick={() => setUi({ gpOpsCamp: c.id })}>
                      <td>
                        <button type="button" className="att-link" onClick={() => setUi({ gpOpsCamp: c.id })}>
                          {c.name}
                          <Icon name="chevR" size={13} />
                        </button>
                      </td>
                      <td className="strong">{pct(present, present + absent)}</td>
                      <td>{present}</td>
                      <td>{absent}</td>
                      <td>{open}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </>
    );
  }

  const classes = [...new Set(list.map((s) => s.class_name))].sort((a, b) => classRank(a) - classRank(b) || a.localeCompare(b, undefined, { numeric: true }));
  const inClass = list.filter((s) => cls === "all" || s.class_name === cls);
  const text = q.trim().toLowerCase();
  const rows = inClass.filter((s) => (status === "all" || (s.status ?? NONE) === status) && (!text || `${s.full_name} ${s.admission_no}`.toLowerCase().includes(text)));
  return (
    <>
      <div className="stu-classes mb" role="group" aria-label="Filter by class">
        {["all", ...classes].map((c) => (
          <button key={c} type="button" className="stu-class" aria-pressed={cls === c} onClick={() => setCls(c)}>
            {c === "all" ? "All" : c}
            <span>{c === "all" ? list.length : list.filter((s) => s.class_name === c).length}</span>
          </button>
        ))}
      </div>
      <Totals rows={inClass.map((s) => s.status)} />
      <div className="card">
        <Bar q={q} onQ={setQ} status={status} onStatus={setStatus} statuses={["Present", "Late", "Absent", NONE]} count={`${rows.length} ${rows.length === 1 ? "student" : "students"}`} />
        <div className="table-wrap">
          <table className="table stu-table">
            <thead>
              <tr>
                <th>Student</th>
                {cls === "all" ? <th>Class</th> : null}
                <th>{fdate(date)}</th>
                <th>This Month</th>
              </tr>
            </thead>
            <tbody>
              {rows.length
                ? rows.slice(0, shown).map((s) => (
                    <tr key={s.id}>
                      <td>
                        <Person name={s.full_name} sub={s.admission_no} />
                      </td>
                      {cls === "all" ? <td>{s.class_name}</td> : null}
                      <td>{s.status ? <GpBadge t={s.status} kind={KIND[s.status] ?? "gray"} /> : <span className="sm muted">{NONE}</span>}</td>
                      <td>
                        <b>{pct(s.present, s.marked)}</b> <span className="sm muted">{s.marked ? `${s.present} of ${s.marked} days` : ""}</span>
                      </td>
                    </tr>
                  ))
                : tblEmpty(cls === "all" ? 4 : 3, "No students match the selected filters.")}
            </tbody>
          </table>
        </div>
        <More left={rows.length - shown} onMore={() => setShown(shown + PAGE_SIZE)} />
      </div>
    </>
  );
}

function StaffTab({ campus, date }: { campus: string; date: string }) {
  const { staff } = useExecutive();
  const { marks } = useStaffAttendance(date, staff);
  const [role, setRole] = useState("all");
  const [status, setStatus] = useState("all");
  const [q, setQ] = useState("");
  const [shown, setShown] = useState(PAGE_SIZE);
  useEffect(() => setShown(PAGE_SIZE), [campus, date, role, status, q]);
  const label = (id: string) => (marks[id]?.status ? STAFF_ATT_LABEL[marks[id]!.status] : NONE);
  const scoped = staff.filter((s) => (campus === "all" || s.campus_id === campus) && (role === "all" || s.role === role));
  const text = q.trim().toLowerCase();
  const rows = scoped.filter((s) => (status === "all" || label(s.id) === status) && (!text || `${s.name} ${s.email}`.toLowerCase().includes(text)));
  const exportCsv = () => {
    if (!rows.length) return designToast("Nothing to export", "warn", "No staff match these filters.");
    const file = `ilmchain-staff-attendance-${date}.csv`;
    downloadCSV(file, [["Date", "Campus", "Staff Name", "Role", "Status", "Remark"], ...rows.map((s) => [date, s.campusName, s.name, s.role, label(s.id), marks[s.id]?.note || ""])]);
    designToast("Staff attendance exported", "ok", `${file} · ${rows.length} row${rows.length === 1 ? "" : "s"}`);
  };
  return (
    <>
      <div className="stu-classes mb" role="group" aria-label="Filter by role">
        {(["all", "School Admin", "Accountant", "Teacher"] as const).map((r) => (
          <button key={r} type="button" className="stu-class" aria-pressed={role === r} onClick={() => setRole(r)}>
            {r === "all" ? "All" : `${r}s`}
            <span>{staff.filter((s) => (campus === "all" || s.campus_id === campus) && (r === "all" || s.role === r)).length}</span>
          </button>
        ))}
      </div>
      <Totals rows={scoped.map((s) => (marks[s.id]?.status ? label(s.id) : null))} />
      <div className="card">
        <Bar q={q} onQ={setQ} status={status} onStatus={setStatus} statuses={["Present", "Late", "Absent", "Leave", NONE]} count={`${rows.length} staff`}>
          <button type="button" className="btn btn-sm" onClick={exportCsv}>
            <Icon name="download" size={13} />
            Export CSV
          </button>
        </Bar>
        <div className="table-wrap">
          <table className="table stu-table">
            <thead>
              <tr>
                <th>Staff Member</th>
                <th>Role</th>
                {campus === "all" ? <th>Campus</th> : null}
                <th>{fdate(date)}</th>
              </tr>
            </thead>
            <tbody>
              {rows.length
                ? rows.slice(0, shown).map((s) => {
                    const mark = marks[s.id];
                    return (
                      <tr key={s.id}>
                        <td>
                          <Person name={s.name} sub={s.email} />
                        </td>
                        <td>
                          <RoleBadge role={s.role} />
                        </td>
                        {campus === "all" ? <td>{s.campusName}</td> : null}
                        <td>
                          {mark?.status ? <GpBadge t={label(s.id)} kind={STAFF_ATT_KIND[mark.status]} /> : <span className="sm muted">{NONE}</span>}
                          {mark?.note ? <div className="sm muted">{mark.note}</div> : null}
                        </td>
                      </tr>
                    );
                  })
                : tblEmpty(campus === "all" ? 4 : 3, "No staff match the selected filters.")}
            </tbody>
          </table>
        </div>
        <More left={rows.length - shown} onMore={() => setShown(shown + PAGE_SIZE)} />
      </div>
    </>
  );
}

export function AttendanceLive() {
  const { ui, setUi } = useExecutive();
  const { C } = useGpCampuses();
  const [date, setDate] = useState(() => getAppToday());
  const campus = C.some((c) => c.id === ui.gpOpsCamp) ? ui.gpOpsCamp : "all";
  const view = ui.gpOpsView === "staff" ? "staff" : "students";
  return (
    <>
      <GpHead title="Attendance" sub="Who was present, by campus and class." />
      <div className="card mb">
        <div className="cf-bar" style={{ borderBottom: 0 }}>
          <Segx
            opts={[
              ["students", "Students"],
              ["staff", "Staff"],
            ]}
            cur={view}
            onPick={(v) => setUi({ gpOpsView: v })}
          />
          <span className="grow" />
          <CalendarFilter type="date" value={date} max={getAppToday()} clearable={false} minWidth={168} ariaLabel="Attendance date" onChange={(v) => v && setDate(v)} />
          <select className="input" style={{ width: "auto", height: 34 }} value={campus} onChange={(e) => setUi({ gpOpsCamp: e.target.value })} aria-label="Filter by campus">
            <option value="all">All Campuses</option>
            {C.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>
      {view === "students" ? <StudentsTab campus={campus} date={date} /> : <StaffTab campus={campus} date={date} />}
    </>
  );
}
