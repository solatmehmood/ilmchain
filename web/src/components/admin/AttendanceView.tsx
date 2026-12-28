"use client";

/**
 * School Admin · Attendance — supports Daily Register and Monthly Track for both
 * Students (per class/section or campus-wide monthly summary) and Staff (campus-wide
 * daily register + monthly payroll attendance summary).
 */

import React, { useEffect, useMemo, useState } from "react";
import { Icon } from "@/components/design/Icon";
import { SearchSelect } from "@/components/design/SearchSelect";
import { DEFAULT_PAGE_SIZE } from "@/components/design/TablePagination";
import { fdate } from "@/lib/design/charts";
import { designToast } from "@/lib/design/toasts";
import { downloadCSV } from "@/lib/utils/format";
import { AdBadge, AdHead, AdRoleBadge, AdStat, DateWrap, Person, Segx } from "@/components/admin/adKit";
import { useAdminUi, useAdminView } from "@/components/admin/adminUi";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import {
  apiFetchStaffAttendanceMonth,
  apiFetchStudentAttendance,
  apiFetchStudentAttendanceMonth,
  apiSaveStudentAttendance,
} from "@/lib/services/adminApi";
import {
  STAFF_ATT_LABEL,
  summarizeStaffAtt,
  useStaffAttendance,
  type StaffAttEntry,
  type StaffAttStatus,
} from "@/lib/services/staffAttendance";

type Mk = "P" | "A" | "L" | "Lv";
const LBL: Record<Mk, string> = { P: "Present", A: "Absent", L: "Late", Lv: "Leave" };
const SEED: Record<string, Mk> = { "ST-2601": "P", "ST-2602": "P", "ST-2603": "L", "ST-2604": "P" };
const pad = (n: number) => String(n).padStart(2, "0");
const STU_PAGE_SIZE = DEFAULT_PAGE_SIZE;

function formatMonthLabel(ym: string): string {
  const m = /^(\d{4})-(\d{2})$/.exec(ym);
  if (!m) return ym;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, 1);
  return d.toLocaleDateString("en-GB", { month: "short", year: "numeric" });
}

interface MonthlyTallies {
  P: number;
  L: number;
  Lv: number;
  A: number;
  marked: number;
  pct: number | null;
}

function makeTallies(P: number, L: number, Lv: number, A: number): MonthlyTallies {
  const marked = P + L + Lv + A;
  const pct = marked > 0 ? Math.round(((P + L) / marked) * 1000) / 10 : null;
  return { P, L, Lv, A, marked, pct };
}

export function AttendanceView() {
  const { guard, locked } = useAdminUi();
  const v = useAdminView();
  const [tab, setTab] = useState<"students" | "staff">("students");
  const [mode, setMode] = useState<"daily" | "monthly">("daily");
  const [cls, setCls] = useState(v.classLabels[0] ?? "");
  const [date, setDate] = useState(v.today);
  const [month, setMonth] = useState(() => v.today.slice(0, 7));
  const [q, setQ] = useState("");
  const [f, setF] = useState("all");
  const [refreshTick, setRefreshTick] = useState(0);

  // Student attendance register state
  const backend = isSupabaseConfigured();
  const [saved, setSaved] = useState<Record<string, Record<string, Mk>>>({});
  const [savingStu, setSavingStu] = useState(false);
  const key = `${cls}|${date}`;
  const [draft, setDraft] = useState<Record<string, Record<string, Mk>>>({});
  const d: Record<string, Mk> = draft[key] ?? saved[key] ?? (!backend && date === v.today ? SEED : {});
  const dirty = !!draft[key];
  const isSaved = !!saved[key];
  const kids = v.students.filter((s) => s.className === cls).sort((a, b) => a.roll - b.roll);
  const kidIds = kids.map((s) => s.id).join("|");

  // Classes load after the first render in Supabase mode.
  const firstClass = v.classLabels[0] ?? "";
  useEffect(() => {
    if (!cls && firstClass) setCls(firstClass);
  }, [cls, firstClass]);

  useEffect(() => {
    if (!backend || !date || !cls) return;
    let alive = true;
    apiFetchStudentAttendance(date)
      .then((rows) => {
        if (!alive) return;
        const map: Record<string, Mk> = {};
        for (const r of rows) {
          const mk: Mk =
            r.status === "Late"
              ? "L"
              : r.status === "Absent"
                ? r.note?.toLowerCase().includes("leave")
                  ? "Lv"
                  : "A"
                : "P";
          if (kidIds.split("|").includes(r.admissionNo)) map[r.admissionNo] = mk;
        }
        if (Object.keys(map).length > 0) {
          setSaved((prev) => ({ ...prev, [`${cls}|${date}`]: map }));
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [backend, cls, date, kidIds]);

  // Monthly student attendance state
  const [stuMonthCls, setStuMonthCls] = useState("all");
  const [stuMonthQ, setStuMonthQ] = useState("");
  const [stuMonthPage, setStuMonthPage] = useState(1);
  const [stuMonthLoading, setStuMonthLoading] = useState(false);
  const [stuMonthRows, setStuMonthRows] = useState<
    Array<{ studentId: string; admissionNo: string; date: string; status: "Present" | "Absent" | "Late"; note: string | null }>
  >([]);

  useEffect(() => {
    setStuMonthPage(1);
  }, [month, stuMonthCls, stuMonthQ]);

  useEffect(() => {
    if (!backend || mode !== "monthly" || tab !== "students" || !month) return;
    let alive = true;
    setStuMonthLoading(true);
    apiFetchStudentAttendanceMonth(month)
      .then((rows) => {
        if (!alive) return;
        setStuMonthRows(rows);
      })
      .catch((err) => {
        if (!alive) return;
        setStuMonthRows([]);
        designToast(err instanceof Error ? `Could not load monthly attendance. ${err.message}` : "Could not load monthly attendance.", "error");
      })
      .finally(() => {
        if (alive) setStuMonthLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [backend, mode, tab, month, refreshTick]);

  // Monthly staff attendance state
  const [staffMonthRole, setStaffMonthRole] = useState("all");
  const [staffMonthQ, setStaffMonthQ] = useState("");
  const [staffMonthLoading, setStaffMonthLoading] = useState(false);
  const [staffMonthRows, setStaffMonthRows] = useState<
    Array<{ staffId: string; date: string; status: "P" | "A" | "L" | "Lv"; note: string | null }>
  >([]);

  useEffect(() => {
    if (!backend || mode !== "monthly" || tab !== "staff" || !month) return;
    let alive = true;
    setStaffMonthLoading(true);
    apiFetchStaffAttendanceMonth(month)
      .then((rows) => {
        if (!alive) return;
        setStaffMonthRows(rows);
      })
      .catch(() => {
        if (alive) setStaffMonthRows([]);
      })
      .finally(() => {
        if (alive) setStaffMonthLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [backend, mode, tab, month, refreshTick]);

  const cnt = { P: 0, A: 0, L: 0, Lv: 0 } as Record<Mk, number>;
  kids.forEach((s) => d[s.id] && cnt[d[s.id]!]++);
  const unmarked = kids.filter((s) => !d[s.id]).length;
  const qq = q.trim().toLowerCase();
  const list = kids.filter(
    (s) =>
      (f === "all" || (f === "none" ? !d[s.id] : d[s.id] === f)) &&
      (!qq || `${s.name} ${s.id} ${pad(s.roll)}`.toLowerCase().includes(qq))
  );
  const dw = new Date(`${date}T00:00:00`).getDay();
  const set = (patch: Record<string, Mk>) => {
    if (!guard()) return;
    setDraft((x) => ({ ...x, [key]: { ...d, ...patch } }));
  };
  const save = async () => {
    if (!guard() || savingStu) return;
    if (backend) {
      const entries = kids
        .filter((s) => Boolean(d[s.id]) && Boolean(s.dbId))
        .map((s) => {
          const mk = d[s.id]!;
          return {
            student_id: s.dbId!,
            status: (mk === "P" ? "Present" : mk === "L" ? "Late" : "Absent") as "Present" | "Absent" | "Late",
            note: mk === "Lv" ? "On leave" : null,
          };
        });
      if (entries.length === 0) {
        designToast("Mark at least one student before saving.", "warn");
        return;
      }
      setSavingStu(true);
      try {
        await apiSaveStudentAttendance(date, entries);
      } catch (err) {
        designToast(err instanceof Error ? err.message : "Could not save student attendance.", "error");
        setSavingStu(false);
        return;
      }
      setSavingStu(false);
      void v.reload();
    }
    setSaved((x) => ({ ...x, [key]: d }));
    setDraft((x) => {
      const n = { ...x };
      delete n[key];
      return n;
    });
    setRefreshTick((n) => n + 1);
    designToast(
      "Attendance saved",
      "ok",
      `${cls} · ${fdate(date)} · ${cnt.P} present, ${cnt.L} late, ${cnt.Lv} leave, ${cnt.A} absent`
    );
  };

  // Staff attendance register state (shared with School Owner)
  const [staffRole, setStaffRole] = useState("all");
  const [staffQ, setStaffQ] = useState("");
  const [staffF, setStaffF] = useState("all");
  const { marks: savedStaffMarks, isSavedForDate: staffSaved, saveDayMarks, register: staffRegister } = useStaffAttendance(date, v.staff);
  const [staffDraft, setStaffDraft] = useState<Record<string, Record<string, StaffAttEntry>>>({});
  const curStaffMarks: Record<string, StaffAttEntry> = staffDraft[date] ?? savedStaffMarks;
  const staffDirty = !!staffDraft[date];
  // Deactivated staff leave the register, except on days they already have a mark.
  const regStaff = backend ? v.staff.filter((s) => s.status !== "Inactive" || curStaffMarks[s.id]) : v.staff;
  const staffSummary = summarizeStaffAtt(
    regStaff.map((s) => s.id),
    curStaffMarks
  );

  const sq = staffQ.trim().toLowerCase();
  const staffList = regStaff.filter((s) => {
    const mk = curStaffMarks[s.id]?.status;
    return (
      (staffRole === "all" || s.role === staffRole) &&
      (staffF === "all" || (staffF === "none" ? !mk : mk === staffF)) &&
      (!sq || `${s.name} ${s.email} ${s.assignment} ${s.role}`.toLowerCase().includes(sq))
    );
  });

  const setStaffMark = (staffId: string, status: StaffAttStatus) => {
    if (!guard()) return;
    setStaffDraft((prev) => ({
      ...prev,
      [date]: {
        ...curStaffMarks,
        [staffId]: { ...curStaffMarks[staffId], status },
      },
    }));
  };

  const setStaffNote = (staffId: string, note: string) => {
    if (!guard()) return;
    const existing = curStaffMarks[staffId];
    setStaffDraft((prev) => ({
      ...prev,
      [date]: {
        ...curStaffMarks,
        [staffId]: { status: existing?.status ?? "P", note },
      },
    }));
  };

  const markAllStaffPresent = () => {
    if (!guard()) return;
    const next: Record<string, StaffAttEntry> = { ...curStaffMarks };
    staffList.forEach((s) => {
      next[s.id] = { ...next[s.id], status: "P" };
    });
    setStaffDraft((prev) => ({ ...prev, [date]: next }));
  };

  const saveStaff = async () => {
    if (!guard()) return;
    const campusByStaff = Object.fromEntries(v.staff.map((s) => [s.id, s.campus_id]));
    if (!(await saveDayMarks(date, curStaffMarks, campusByStaff))) return;
    setStaffDraft((prev) => {
      const next = { ...prev };
      delete next[date];
      return next;
    });
    setRefreshTick((n) => n + 1);
    designToast(
      "Staff attendance saved",
      "ok",
      `${v.campusName} · ${fdate(date)} · ${staffSummary.present} present, ${staffSummary.late} late, ${staffSummary.leave} leave, ${staffSummary.absent} absent.`
    );
  };

  // Monthly student tallies aggregated by admissionNo (and dbId fallback)
  const studentMonthlyData = useMemo(() => {
    const byStudent = new Map<string, Map<string, Mk>>();
    const prefix = `${month}-`;

    if (backend) {
      for (const r of stuMonthRows) {
        if (!r.date.startsWith(prefix)) continue;
        const mk: Mk =
          r.status === "Late"
            ? "L"
            : r.status === "Absent"
              ? r.note?.toLowerCase().includes("leave")
                ? "Lv"
                : "A"
              : "P";
        let dayMap = byStudent.get(r.admissionNo);
        if (!dayMap) {
          dayMap = new Map();
          byStudent.set(r.admissionNo, dayMap);
        }
        dayMap.set(r.date, mk);
      }
    } else {
      // Merge locally saved daily registers for the selected month
      for (const [k, map] of Object.entries(saved)) {
        const dt = k.split("|")[1] ?? "";
        if (!dt.startsWith(prefix)) continue;
        for (const [stuId, mk] of Object.entries(map)) {
          let dayMap = byStudent.get(stuId);
          if (!dayMap) {
            dayMap = new Map();
            byStudent.set(stuId, dayMap);
          }
          dayMap.set(dt, mk);
        }
      }
      if (v.today.startsWith(prefix)) {
        for (const [stuId, mk] of Object.entries(SEED)) {
          let dayMap = byStudent.get(stuId);
          if (!dayMap) {
            dayMap = new Map();
            byStudent.set(stuId, dayMap);
          }
          if (!dayMap.has(v.today)) dayMap.set(v.today, mk);
        }
      }
    }

    const mq = stuMonthQ.trim().toLowerCase();
    const rows = v.students
      .filter((s) => {
        if (stuMonthCls !== "all" && s.className !== stuMonthCls) return false;
        if (mq && !`${s.name} ${s.id} ${s.className} ${pad(s.roll)}`.toLowerCase().includes(mq)) return false;
        return true;
      })
      .sort((a, b) => a.className.localeCompare(b.className) || a.roll - b.roll)
      .map((s) => {
        const dayMap = byStudent.get(s.id);
        let P = 0,
          L = 0,
          Lv = 0,
          A = 0;
        if (dayMap) {
          for (const mk of dayMap.values()) {
            if (mk === "P") P++;
            else if (mk === "L") L++;
            else if (mk === "Lv") Lv++;
            else A++;
          }
        }
        return { student: s, tallies: makeTallies(P, L, Lv, A) };
      });

    const withMarks = rows.filter((r) => r.tallies.marked > 0);
    const avgPct =
      withMarks.length > 0
        ? Math.round((withMarks.reduce((acc, r) => acc + (r.tallies.pct ?? 0), 0) / withMarks.length) * 10) / 10
        : null;
    const totalAbsences = rows.reduce((acc, r) => acc + r.tallies.A, 0);
    const below85 = withMarks.filter((r) => (r.tallies.pct ?? 100) < 85).length;

    return { rows, avgPct, totalAbsences, below85, markedStudents: withMarks.length };
  }, [backend, month, stuMonthRows, saved, v.students, v.today, stuMonthCls, stuMonthQ]);

  const stuTotalPages = Math.max(1, Math.ceil(studentMonthlyData.rows.length / STU_PAGE_SIZE));
  const safeStuPage = Math.min(stuMonthPage, stuTotalPages);
  const stuPageRows = studentMonthlyData.rows.slice((safeStuPage - 1) * STU_PAGE_SIZE, safeStuPage * STU_PAGE_SIZE);

  // Monthly staff tallies aggregated by staffId for payroll
  const staffMonthlyData = useMemo(() => {
    const byStaff = new Map<string, Map<string, StaffAttStatus>>();
    const prefix = `${month}-`;

    // Local register first (acts as fallback & instant local state)
    for (const [dt, dayEntries] of Object.entries(staffRegister)) {
      if (!dt.startsWith(prefix)) continue;
      for (const [sid, entry] of Object.entries(dayEntries)) {
        let dayMap = byStaff.get(sid);
        if (!dayMap) {
          dayMap = new Map();
          byStaff.set(sid, dayMap);
        }
        dayMap.set(dt, entry.status);
      }
    }

    // Supabase rows override local register for the same staff+date
    if (backend) {
      for (const r of staffMonthRows) {
        if (!r.date.startsWith(prefix)) continue;
        let dayMap = byStaff.get(r.staffId);
        if (!dayMap) {
          dayMap = new Map();
          byStaff.set(r.staffId, dayMap);
        }
        dayMap.set(r.date, r.status);
      }
    }

    const mq = staffMonthQ.trim().toLowerCase();
    const rows = v.staff
      .filter((s) => {
        // Someone deactivated mid-month still needs their payable days.
        if (backend && s.status === "Inactive" && !byStaff.has(s.id)) return false;
        if (staffMonthRole !== "all" && s.role !== staffMonthRole) return false;
        if (mq && !`${s.name} ${s.email} ${s.role} ${s.assignment}`.toLowerCase().includes(mq)) return false;
        return true;
      })
      .map((s) => {
        const dayMap = byStaff.get(s.id);
        let P = 0,
          L = 0,
          Lv = 0,
          A = 0;
        if (dayMap) {
          for (const mk of dayMap.values()) {
            if (mk === "P") P++;
            else if (mk === "L") L++;
            else if (mk === "Lv") Lv++;
            else A++;
          }
        }
        const tallies = makeTallies(P, L, Lv, A);
        const payableDays = P + L + Lv;
        return { staff: s, tallies, payableDays };
      });

    const withMarks = rows.filter((r) => r.tallies.marked > 0);
    const avgPct =
      withMarks.length > 0
        ? Math.round((withMarks.reduce((acc, r) => acc + (r.tallies.pct ?? 0), 0) / withMarks.length) * 10) / 10
        : null;
    const totalPayable = rows.reduce((acc, r) => acc + r.payableDays, 0);
    const totalAbsent = rows.reduce((acc, r) => acc + r.tallies.A, 0);

    return { rows, avgPct, totalPayable, totalAbsent, markedStaff: withMarks.length };
  }, [backend, month, staffMonthRows, staffRegister, v.staff, staffMonthRole, staffMonthQ]);

  const exportStaffCsv = () => {
    downloadCSV(`ilmchain-staff-attendance-${date}.csv`, [
      ["Date", "Campus", "Staff Name", "Role", "Assignment", "Status", "Remark"],
      ...staffList.map((s) => {
        const entry = curStaffMarks[s.id];
        return [
          date,
          v.campusName,
          s.name,
          s.role,
          s.assignment || "",
          entry?.status ? STAFF_ATT_LABEL[entry.status] : "Unmarked",
          entry?.note || "",
        ];
      }),
    ]);
    designToast("Staff attendance exported", "ok", `ilmchain-staff-attendance-${date}.csv · ${staffList.length} rows`);
  };

  const exportStaffMonthlyCsv = () => {
    downloadCSV(`ilmchain-staff-payroll-attendance-${month}.csv`, [
      ["Month", "Campus", "Staff Name", "Role", "Email", "Days Marked", "Present", "Late", "Leave", "Absent", "Payable Days", "Attendance %"],
      ...staffMonthlyData.rows.map(({ staff, tallies, payableDays }) => [
        month,
        v.campusName,
        staff.name,
        staff.role,
        staff.email,
        String(tallies.marked),
        String(tallies.P),
        String(tallies.L),
        String(tallies.Lv),
        String(tallies.A),
        String(payableDays),
        tallies.pct !== null ? `${tallies.pct}%` : "—",
      ]),
    ]);
    designToast(
      "Payroll attendance exported",
      "ok",
      `ilmchain-staff-payroll-attendance-${month}.csv · ${staffMonthlyData.rows.length} staff`
    );
  };

  const exportStudentMonthlyCsv = () => {
    downloadCSV(`ilmchain-student-attendance-${month}.csv`, [
      ["Month", "Campus", "Roll", "Admission ID", "Student Name", "Class", "Days Marked", "Present", "Late", "Leave", "Absent", "Attendance %"],
      ...studentMonthlyData.rows.map(({ student, tallies }) => [
        month,
        v.campusName,
        pad(student.roll),
        student.id,
        student.name,
        student.className,
        String(tallies.marked),
        String(tallies.P),
        String(tallies.L),
        String(tallies.Lv),
        String(tallies.A),
        tallies.pct !== null ? `${tallies.pct}%` : "—",
      ]),
    ]);
    designToast(
      "Student monthly attendance exported",
      "ok",
      `ilmchain-student-attendance-${month}.csv · ${studentMonthlyData.rows.length} students`
    );
  };

  const monthLabel = formatMonthLabel(month);

  return (
    <>
      <AdHead
        school={v.school}
        campus={v.campusName}
        title={mode === "daily" ? "Daily Attendance" : "Monthly Attendance Track"}
        sub={
          mode === "daily"
            ? tab === "students"
              ? "Mark each student present, absent, late or on leave, then save."
              : "Track daily attendance for teachers, accountants, and campus staff."
            : tab === "students"
              ? `Monthly attendance totals per student for ${monthLabel}.`
              : `Monthly staff attendance & payable days for payroll (${monthLabel}).`
        }
        actions={
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            {mode === "daily" && tab === "staff" ? (
              <button type="button" className="btn" onClick={exportStaffCsv}>
                <Icon name="download" size={14} />
                Export
              </button>
            ) : mode === "monthly" && tab === "staff" ? (
              <button type="button" className="btn" onClick={exportStaffMonthlyCsv}>
                <Icon name="download" size={14} />
                Export Payroll CSV
              </button>
            ) : mode === "monthly" && tab === "students" ? (
              <button type="button" className="btn" onClick={exportStudentMonthlyCsv}>
                <Icon name="download" size={14} />
                Export Monthly CSV
              </button>
            ) : null}
          </div>
        }
      />

      <div className="att-switch mb">
        <Segx
          cur={tab}
          onPick={(x) => setTab(x as "students" | "staff")}
          opts={[
            ["students", <><Icon name="users" size={13} />Students</>, v.students.length],
            ["staff", <><Icon name="user" size={13} />Staff</>, regStaff.length],
          ]}
        />
        <Segx
          cur={mode}
          onPick={(x) => setMode(x as "daily" | "monthly")}
          opts={[
            ["daily", "Daily Register"],
            ["monthly", "Monthly Track"],
          ]}
        />
      </div>

      {tab === "students" && mode === "daily" ? (
        <div className="card">
          <div className="toolbar" style={{ flexWrap: "wrap", gap: 8 }}>
            <SearchSelect
              name="cls"
              compact
              opts={v.classLabels}
              value={cls}
              onChange={setCls}
              aria-label="Class and section"
            />
            <DateWrap
              type="date"
              max={v.today}
              title="Attendance date"
              ariaLabel="Attendance date"
              width={148}
              value={date}
              label={fdate(date)}
              onChange={(x) => setDate(x || v.today)}
            />
            <div className="search">
              <Icon name="search" size={15} />
              <input
                type="search"
                placeholder="Search student…"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                aria-label="Search student"
              />
            </div>
            {f !== "all" || q || date !== v.today ? (
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => { setF("all"); setQ(""); setDate(v.today); }}>
                <Icon name="x" size={13} />
                Reset
              </button>
            ) : null}
            <span className="grow" />
            <button
              type="button"
              className="btn btn-sm"
              data-write=""
              onClick={() => set(Object.fromEntries(kids.map((s) => [s.id, "P" as Mk])))}
            >
              <Icon name="tick" size={14} />
              Mark all present
            </button>
          </div>
          <div className="toolbar att-filter">
            <Segx
              cur={f}
              onPick={setF}
              opts={[
                ["all", "All", kids.length],
                ["P", "Present", cnt.P],
                ["A", "Absent", cnt.A],
                ["L", "Late", cnt.L],
                ["Lv", "Leave", cnt.Lv],
                ["none", "Unmarked", unmarked],
              ]}
            />
          </div>
          {dw === 0 || dw === 6 ? (
            <div className="sm sec row" style={{ padding: "10px 16px", borderBottom: "1px solid var(--border)" }}>
              <Icon name="info" size={15} /> {fdate(date)} is a weekend. Attendance is normally not required.
            </div>
          ) : null}
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th style={{ width: 70 }}>Roll</th>
                  <th>Student</th>
                  <th>Status</th>
                  <th className="r">Term attendance</th>
                </tr>
              </thead>
              <tbody id="att-body">
                {!kids.length ? (
                  <tr>
                    <td colSpan={4}>
                      <div className="empty-row">No students in this section yet.</div>
                    </td>
                  </tr>
                ) : list.length ? (
                  list.map((s) => (
                    <tr key={s.id}>
                      <td className="mono">{pad(s.roll)}</td>
                      <td>
                        <Person name={s.name} sub={s.id} />
                      </td>
                      <td>
                        <div className="att-btns" role="radiogroup" aria-label={`Status for ${s.name}`}>
                          {(["P", "A", "L", "Lv"] as Mk[]).map((x) => (
                            <button
                              type="button"
                              key={x}
                              className={`${x} ${d[s.id] === x ? "on" : ""}`}
                              aria-pressed={d[s.id] === x}
                              disabled={locked}
                              onClick={() => set({ [s.id]: x })}
                            >
                              {LBL[x]}
                            </button>
                          ))}
                        </div>
                      </td>
                      <td className="r sec">{s.attendancePct == null ? "—" : `${s.attendancePct}%`}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={4}>
                      <div className="empty-row">No students match this filter.</div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="card-foot">
            {isSaved && !dirty ? (
              <span className="saved-note">
                <Icon name="tick" size={16} /> Attendance saved for {cls} · {fdate(date)}
                {cnt.A && !backend ? ` · ${cnt.A} absence alert${cnt.A > 1 ? "s" : ""} sent to parents` : ""}
              </span>
            ) : dirty ? (
              <span className="dirty-note">
                <Icon name="clock" size={16} /> Unsaved changes
                {unmarked ? ` · ${unmarked} student${unmarked > 1 ? "s" : ""} still unmarked` : ""}
              </span>
            ) : (
              <span className="muted">Not yet marked for {fdate(date)}.</span>
            )}
            <span className="row">
              {dirty ? (
                <button
                  type="button"
                  className="btn"
                  onClick={() =>
                    setDraft((x) => {
                      const n = { ...x };
                      delete n[key];
                      return n;
                    })
                  }
                >
                  Discard
                </button>
              ) : null}
              <button type="button" className="btn btn-primary" data-write="" disabled={savingStu} onClick={() => void save()}>
                {savingStu ? "Saving…" : "Save attendance"}
              </button>
            </span>
          </div>
        </div>
      ) : tab === "students" && mode === "monthly" ? (
        <>
          <div className="stats stats-4">
            <AdStat
              label="Total students"
              value={studentMonthlyData.rows.length}
              sub={`${studentMonthlyData.markedStudents} with attendance in ${monthLabel}`}
            />
            <AdStat
              label="Average attendance"
              value={studentMonthlyData.avgPct !== null ? `${studentMonthlyData.avgPct}%` : "—"}
              sub={`Across marked days in ${monthLabel}`}
            />
            <AdStat
              label="Absent"
              value={studentMonthlyData.totalAbsences}
              sub="Total student-days absent"
            />
            <AdStat
              label="Needs attention"
              value={studentMonthlyData.below85}
              sub="Students below 85% attendance"
            />
          </div>

          <div className="card">
            <div className="toolbar" style={{ flexWrap: "wrap", gap: 8 }}>
              <DateWrap
                type="month"
                max={v.today.slice(0, 7)}
                title="Attendance month"
                ariaLabel="Attendance month"
                width={156}
                value={month}
                label={monthLabel}
                onChange={(x) => setMonth(x || v.today.slice(0, 7))}
              />
              <SearchSelect
                compact
                opts={[["all", "All classes"], ...v.classLabels.map((c): [string, string] => [c, c])]}
                value={stuMonthCls}
                onChange={setStuMonthCls}
                aria-label="Filter by class"
              />
              <div className="search">
                <Icon name="search" size={15} />
                <input
                  type="search"
                  placeholder="Search student…"
                  value={stuMonthQ}
                  onChange={(e) => setStuMonthQ(e.target.value)}
                  aria-label="Search student"
                />
              </div>
              <span className="grow" />
              {stuMonthLoading ? <span className="sm muted">Loading {monthLabel}…</span> : null}
            </div>

            <div className="table-wrap">
              <table className="table" data-paginated="true">
                <thead>
                  <tr>
                    <th style={{ width: 64 }}>Roll</th>
                    <th>Student</th>
                    <th>Class</th>
                    <th className="r">Days Marked</th>
                    <th className="r">Present</th>
                    <th className="r">Late</th>
                    <th className="r">Leave</th>
                    <th className="r">Absent</th>
                    <th className="r">Attendance %</th>
                  </tr>
                </thead>
                <tbody>
                  {!v.students.length ? (
                    <tr>
                      <td colSpan={9}>
                        <div className="empty-row">{v.dataStatus === "ready" ? "No students enrolled in this campus yet." : v.dataStatus === "loading" ? "Loading…" : "Could not load students."}</div>
                      </td>
                    </tr>
                  ) : stuPageRows.length ? (
                    stuPageRows.map(({ student: s, tallies }) => (
                      <tr key={s.id}>
                        <td className="mono">{pad(s.roll)}</td>
                        <td>
                          <Person name={s.name} sub={s.id} />
                        </td>
                        <td className="sm">{s.className}</td>
                        <td className="r mono">{tallies.marked}</td>
                        <td className="r mono">{tallies.P}</td>
                        <td className="r mono">{tallies.L}</td>
                        <td className="r mono">{tallies.Lv}</td>
                        <td className="r mono">{tallies.A}</td>
                        <td className="r">
                          {tallies.pct !== null ? (
                            <AdBadge
                              t={`${tallies.pct}%`}
                              kind={tallies.pct >= 85 ? "green" : tallies.pct >= 70 ? "amber" : "red"}
                            />
                          ) : (
                            <span className="muted">—</span>
                          )}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={9}>
                        <div className="empty-row">No students match this filter.</div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="card-foot">
              <span className="sm muted">
                {studentMonthlyData.rows.length
                  ? `Showing ${(safeStuPage - 1) * STU_PAGE_SIZE + 1}–${Math.min(
                      safeStuPage * STU_PAGE_SIZE,
                      studentMonthlyData.rows.length
                    )} of ${studentMonthlyData.rows.length} students · ${monthLabel}`
                  : `0 students · ${monthLabel}`}
              </span>
              {stuTotalPages > 1 ? (
                <span className="row" style={{ gap: 6 }}>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={safeStuPage <= 1}
                    onClick={() => setStuMonthPage((p) => Math.max(1, p - 1))}
                  >
                    Prev
                  </button>
                  <span className="sm muted">
                    Page {safeStuPage} of {stuTotalPages}
                  </span>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={safeStuPage >= stuTotalPages}
                    onClick={() => setStuMonthPage((p) => Math.min(stuTotalPages, p + 1))}
                  >
                    Next
                  </button>
                </span>
              ) : null}
            </div>
          </div>
        </>
      ) : tab === "staff" && mode === "daily" ? (
        <>
          <div className="stats stats-4">
            <AdStat
              label="Attendance today"
              value={staffSummary.ratePct !== null ? `${staffSummary.ratePct}%` : "—"}
              sub={`${staffSummary.present + staffSummary.late} of ${staffSummary.marked} marked staff on duty`}
            />
            <AdStat
              label="Present"
              value={staffSummary.present}
              sub={`Out of ${staffSummary.total} campus staff`}
            />
            <AdStat
              label="Late / Leave"
              value={`${staffSummary.late} / ${staffSummary.leave}`}
              sub={`${staffSummary.late} late arrival${staffSummary.late === 1 ? "" : "s"} · ${staffSummary.leave} on leave`}
            />
            <AdStat
              label="Absent"
              value={staffSummary.absent}
              sub={staffSummary.unmarked ? `${staffSummary.unmarked} still unmarked` : "All staff marked"}
            />
          </div>

          <div className="card">
            <div className="toolbar" style={{ flexWrap: "wrap", gap: 8 }}>
              <DateWrap
                type="date"
              max={v.today}
                title="Staff attendance date"
                ariaLabel="Staff attendance date"
                width={156}
                value={date}
                label={fdate(date)}
                onChange={(x) => setDate(x || v.today)}
              />
              <SearchSelect
                compact
                opts={[
                  ["all", "All Roles"],
                  ["School Admin", "School Admin"],
                  ["Accountant", "Accountant"],
                  ["Teacher", "Teacher"],
                ]}
                value={staffRole}
                onChange={setStaffRole}
                aria-label="Filter staff by role"
              />
              <div className="search">
                <Icon name="search" size={15} />
                <input
                  type="search"
                  placeholder="Search staff…"
                  value={staffQ}
                  onChange={(e) => setStaffQ(e.target.value)}
                  aria-label="Search staff"
                />
              </div>
              <span className="grow" />
              <button type="button" className="btn btn-sm" data-write="" onClick={markAllStaffPresent}>
                <Icon name="tick" size={14} />
                Mark all present
              </button>
            </div>
            <div className="toolbar att-filter">
              <Segx
                cur={staffF}
                onPick={setStaffF}
                opts={[
                  ["all", "All"],
                  ["P", "Present"],
                  ["A", "Absent"],
                  ["L", "Late"],
                  ["Lv", "Leave"],
                  ["none", "Unmarked"],
                ]}
              />
            </div>

            {dw === 0 || dw === 6 ? (
              <div className="sm sec row" style={{ padding: "10px 16px", borderBottom: "1px solid var(--border)" }}>
                <Icon name="info" size={15} /> {fdate(date)} is a weekend. Staff attendance is normally not required.
              </div>
            ) : null}

            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Staff Member</th>
                    <th>Role</th>
                    <th>Assignment</th>
                    <th>Status</th>
                    <th>Remark</th>
                  </tr>
                </thead>
                <tbody>
                  {!v.staff.length ? (
                    <tr>
                      <td colSpan={5}>
                        <div className="empty-row">No staff members added for this campus yet.</div>
                      </td>
                    </tr>
                  ) : staffList.length ? (
                    staffList.map((s) => {
                      const entry = curStaffMarks[s.id];
                      return (
                        <tr key={s.id}>
                          <td>
                            <Person name={s.name} sub={s.email} />
                          </td>
                          <td>
                            <AdRoleBadge role={s.role} />
                          </td>
                          <td className="sm">{s.assignment || "—"}</td>
                          <td>
                            <div className="att-btns" role="radiogroup" aria-label={`Attendance for ${s.name}`}>
                              {(["P", "A", "L", "Lv"] as StaffAttStatus[]).map((x) => (
                                <button
                                  type="button"
                                  key={x}
                                  className={`${x} ${entry?.status === x ? "on" : ""}`}
                                  aria-pressed={entry?.status === x}
                                  disabled={locked}
                                  onClick={() => setStaffMark(s.id, x)}
                                >
                                  {STAFF_ATT_LABEL[x]}
                                </button>
                              ))}
                            </div>
                          </td>
                          <td style={{ minWidth: 165 }}>
                            <input
                              type="text"
                              className="input"
                              style={{ height: 30, fontSize: 12.5, padding: "0 9px" }}
                              placeholder="Optional note…"
                              disabled={locked}
                              value={entry?.note ?? ""}
                              onChange={(e) => setStaffNote(s.id, e.target.value)}
                              aria-label={`Remark for ${s.name}`}
                            />
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={5}>
                        <div className="empty-row">No staff members match this filter.</div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="card-foot">
              {staffSaved && !staffDirty ? (
                <span className="saved-note">
                  <Icon name="tick" size={16} /> Staff attendance saved for {v.campusName} · {fdate(date)}
                </span>
              ) : staffDirty ? (
                <span className="dirty-note">
                  <Icon name="clock" size={16} /> Unsaved staff attendance changes
                  {staffSummary.unmarked ? ` · ${staffSummary.unmarked} unmarked` : ""}
                </span>
              ) : (
                <span className="muted">
                  {backend ? `No staff attendance saved for ${date === v.today ? "today" : fdate(date)} yet.` : `Showing ${date === v.today ? "today’s default register" : `register for ${fdate(date)}`} — click Save to confirm.`}
                </span>
              )}
              <span className="row">
                {staffDirty ? (
                  <button
                    type="button"
                    className="btn"
                    onClick={() =>
                      setStaffDraft((prev) => {
                        const next = { ...prev };
                        delete next[date];
                        return next;
                      })
                    }
                  >
                    Discard
                  </button>
                ) : null}
                <button type="button" className="btn btn-primary" data-write="" onClick={saveStaff}>
                  Save staff attendance
                </button>
              </span>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="stats stats-4">
            <AdStat
              label="Total staff"
              value={staffMonthlyData.rows.length}
              sub={`${staffMonthlyData.markedStaff} with attendance in ${monthLabel}`}
            />
            <AdStat
              label="Average attendance"
              value={staffMonthlyData.avgPct !== null ? `${staffMonthlyData.avgPct}%` : "—"}
              sub={`Across marked days in ${monthLabel}`}
            />
            <AdStat
              label="Present"
              value={staffMonthlyData.totalPayable}
              sub="Total payable days (Present + Late + Leave)"
            />
            <AdStat
              label="Absent"
              value={staffMonthlyData.totalAbsent}
              sub="Total absent days (payroll deductions)"
            />
          </div>

          <div className="card">
            <div className="toolbar" style={{ flexWrap: "wrap", gap: 8 }}>
              <DateWrap
                type="month"
                max={v.today.slice(0, 7)}
                title="Payroll month"
                ariaLabel="Payroll month"
                width={156}
                value={month}
                label={monthLabel}
                onChange={(x) => setMonth(x || v.today.slice(0, 7))}
              />
              <SearchSelect
                compact
                opts={[
                  ["all", "All Roles"],
                  ["School Admin", "School Admin"],
                  ["Accountant", "Accountant"],
                  ["Teacher", "Teacher"],
                ]}
                value={staffMonthRole}
                onChange={setStaffMonthRole}
                aria-label="Filter staff by role"
              />
              <div className="search">
                <Icon name="search" size={15} />
                <input
                  type="search"
                  placeholder="Search staff…"
                  value={staffMonthQ}
                  onChange={(e) => setStaffMonthQ(e.target.value)}
                  aria-label="Search staff"
                />
              </div>
              <span className="grow" />
              {staffMonthLoading ? <span className="sm muted">Loading {monthLabel}…</span> : null}
            </div>

            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Staff Member</th>
                    <th>Role</th>
                    <th className="r">Days Marked</th>
                    <th className="r">Present</th>
                    <th className="r">Late</th>
                    <th className="r">Leave</th>
                    <th className="r">Absent</th>
                    <th className="r">Payable Days</th>
                    <th className="r">Attendance %</th>
                  </tr>
                </thead>
                <tbody>
                  {!v.staff.length ? (
                    <tr>
                      <td colSpan={9}>
                        <div className="empty-row">No staff members added for this campus yet.</div>
                      </td>
                    </tr>
                  ) : staffMonthlyData.rows.length ? (
                    staffMonthlyData.rows.map(({ staff: s, tallies, payableDays }) => (
                      <tr key={s.id}>
                        <td>
                          <Person name={s.name} sub={s.email} />
                        </td>
                        <td>
                          <AdRoleBadge role={s.role} />
                        </td>
                        <td className="r mono">{tallies.marked}</td>
                        <td className="r mono">{tallies.P}</td>
                        <td className="r mono">{tallies.L}</td>
                        <td className="r mono">{tallies.Lv}</td>
                        <td className="r mono">{tallies.A}</td>
                        <td className="r mono" style={{ fontWeight: 700 }}>
                          {payableDays}
                        </td>
                        <td className="r">
                          {tallies.pct !== null ? (
                            <AdBadge
                              t={`${tallies.pct}%`}
                              kind={tallies.pct >= 90 ? "green" : tallies.pct >= 75 ? "amber" : "red"}
                            />
                          ) : (
                            <span className="muted">—</span>
                          )}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={9}>
                        <div className="empty-row">No staff members match this filter.</div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="card-foot">
              <span className="sm muted">
                Payable Days = Present + Late + Approved Leave · Export Payroll CSV to share with Accounts for {monthLabel}.
              </span>
            </div>
          </div>
        </>
      )}
    </>
  );
}
