"use client";

/**
 * Accountant Staff Payroll — manages monthly payroll runs (auto-linked to Staff Attendance
 * absent days with manual overrides, allowances, bonuses, deductions, approval, and disbursement)
 * plus per-staff Salary Structures and printable payslips.
 */

import React from "react";
import { Icon } from "@/components/design/Icon";
import { SearchSelect } from "@/components/design/SearchSelect";
import { Badge, Tween } from "@/components/design/kit";
import { fdate, monthLabel } from "@/lib/design/charts";
import {
  AcHead,
  AdExportBtn,
  AdStat,
  DateWrap,
  Person,
  Segx,
  StatClick,
  money,
  payrollList,
  pf,
  runExport,
  sgCSV,
  sgPDF,
} from "@/components/accountant/acKit";
import { PAY_K, useAcUi, useAcView } from "@/components/accountant/acUi";
import type { PayrollSlip, PayrollStaffRole } from "@/lib/types/domain";

const ROLES: PayrollStaffRole[] = ["Teacher", "School Admin", "Accountant", "Support"];

export function PayrollView() {
  const v = useAcView();
  const { ui, setUi, open, log } = useAcUi();
  const tab = ui.prTab;
  const prMo = ui.prMonth && ui.prMonth !== "all" ? ui.prMonth : "";

  const exportBtn = <AdExportBtn onClick={() => runExport("payroll", v, ui, log)} />;
  const genBtn = (
    <button type="button" className="btn btn-primary" onClick={() => open({ kind: "gen-payroll" })}>
      <Icon name="briefcase" size={14} />
      Generate Payroll
    </button>
  );

  const tabBar = (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 16, flexWrap: "wrap" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <button
          type="button"
          className={`btn btn-sm ${tab === "run" ? "btn-primary" : ""}`}
          onClick={() => setUi({ prTab: "run" })}
        >
          <Icon name="briefcase" size={14} />
          Monthly Payroll ({payrollList(v, ui).length})
        </button>
        <button
          type="button"
          className={`btn btn-sm ${tab === "salaries" ? "btn-primary" : ""}`}
          onClick={() => setUi({ prTab: "salaries" })}
        >
          <Icon name="sliders" size={14} />
          Salary Structure ({v.staff.length})
        </button>
      </div>
    </div>
  );

  /* ---------- Tab 2: Salary Structure ---------- */
  if (tab === "salaries") {
    const q = ui.prQ.trim().toLowerCase();
    const filteredStaff = v.staff.filter((s) => {
      if (ui.prRole !== "all" && s.role !== ui.prRole) return false;
      return !q || `${s.name} ${s.role} ${s.assignment} ${s.email}`.toLowerCase().includes(q);
    });
    const totalMonthlyBase = filteredStaff.reduce((acc, s) => {
      const cfg = v.getStaffSalary(s.id);
      return acc + (cfg ? cfg.baseSalary + cfg.allowances : 0);
    }, 0);

    return (
      <>
        <AcHead
          v={v}
          title="Staff Payroll"
          sub="Configure monthly salary structures, allowances, working days, and bank details for campus staff."
          actions={
            <>
              {exportBtn}
              {genBtn}
            </>
          }
        />
        {tabBar}
        <div className="stats mb">
          <StatClick onClick={() => setUi({ prRole: "all" })}>
            <AdStat label="Campus staff" value={<Tween k="pr-st-cnt" val={v.staff.length} />} sub="Active payroll roster" />
          </StatClick>
          <StatClick onClick={() => setUi({ prRole: "Teacher" })}>
            <AdStat
              label="Teachers"
              value={v.staff.filter((s) => s.role === "Teacher").length}
              sub="Click to filter teachers"
            />
          </StatClick>
          <StatClick onClick={() => setUi({ prRole: "all" })}>
            <AdStat label="Monthly gross commitment" value={money(totalMonthlyBase)} sub="Base + allowances (matching staff)" />
          </StatClick>
          <StatClick onClick={() => setUi({ prTab: "run" })}>
            <AdStat
              label="Payslips issued"
              value={v.payrollSlips.filter((p) => !prMo || p.month === prMo).length}
              sub={prMo ? monthLabel(prMo) : "All months"}
            />
          </StatClick>
        </div>
        <div className="card">
          <div className="toolbar" style={{ flexWrap: "wrap", gap: 8 }}>
            <SearchSelect
              name="prRole"
              compact
              opts={[["all", "All roles"], ...ROLES]}
              value={ui.prRole}
              onChange={(val) => setUi({ prRole: val })}
              aria-label="Filter by role"
            />
            <div className="search">
              <Icon name="search" size={15} />
              <input
                type="search"
                placeholder="Search staff name, role, or assignment…"
                value={ui.prQ}
                onChange={(e) => setUi({ prQ: e.target.value })}
                aria-label="Search staff salaries"
              />
            </div>
            {ui.prRole !== "all" || ui.prQ.trim() ? (
              <button
                type="button"
                className="btn btn-sm btn-ghost"
                onClick={() => setUi({ prRole: "all", prQ: "" })}
              >
                <Icon name="x" size={13} />
                Reset
              </button>
            ) : null}
            <span className="grow" />
            <span className="sm muted">{pf(`${filteredStaff.length} staff members`)}</span>
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Staff Member</th>
                  <th>Role</th>
                  <th>Base Salary</th>
                  <th>Allowances</th>
                  <th>Default Ded.</th>
                  <th>Working Days</th>
                  <th>Gross / Mo</th>
                  <th>Bank Account</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredStaff.length ? (
                  filteredStaff.map((s) => {
                    const cfg = v.getStaffSalary(s.id);
                    const base = cfg?.baseSalary ?? 0;
                    const allow = cfg?.allowances ?? 0;
                    const ded = cfg?.defaultDeduction ?? 0;
                    const wd = cfg?.workingDaysPerMonth ?? 26;
                    return (
                      <tr key={s.id}>
                        <td>
                          <Person name={s.name} sub={s.assignment} />
                        </td>
                        <td>
                          <span className="chip">{s.role}</span>
                        </td>
                        <td className="r num nw">{cfg ? money(base) : <span className="muted">Not set</span>}</td>
                        <td className="r num nw">{allow ? money(allow) : <span className="muted">—</span>}</td>
                        <td className="r num nw">{ded ? `− ${money(ded)}` : <span className="muted">—</span>}</td>
                        <td className="num nw">{wd}d</td>
                        <td className="r num strong nw">{cfg ? money(base + allow) : <span className="muted">—</span>}</td>
                        <td>
                          {cfg?.bankName || cfg?.bankAccount ? (
                            <>
                              <div className="sm strong nw">{cfg.bankName || "Bank"}</div>
                              <div className="cell-sub mono nw">{cfg.bankAccount || "—"}</div>
                            </>
                          ) : (
                            <span className="muted sm">Cash / Not set</span>
                          )}
                        </td>
                        <td className="r nw">
                          {v.isSelf(s.id) ? (
                            <span className="muted sm">Your own salary</span>
                          ) : (
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => open({ kind: "edit-salary", staffId: s.id })}
                            >
                              <Icon name="edit" size={13} />
                              Edit Salary
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={9}>
                      <div className="empty-row">No staff members match these filters.</div>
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

  /* ---------- Tab 1: Monthly Payroll Register ---------- */
  const list = payrollList(v, ui);
  const all = payrollList(v, ui, true);
  const countStatus = (st: string) => all.filter((p) => st === "all" || p.status === st).length;
  const totNet = list.reduce((a, p) => a + p.netPayable, 0);
  const totPaid = list.filter((p) => p.status === "Paid").reduce((a, p) => a + p.netPayable, 0);
  const totPending = totNet - totPaid;
  const totAttDed = list.reduce((a, p) => a + p.attendanceDeduction, 0);
  const approvedIds = list.filter((p) => p.status === "Approved" && !v.isSelf(p.staff_id)).map((p) => p.id);
  const hasFilter = !!prMo || ui.prRole !== "all" || ui.prStatus !== "all" || !!ui.prQ.trim();
  const reset = () => setUi({ prMonth: "all", prRole: "all", prStatus: "all", prQ: "" });

  const csv = () =>
    sgCSV(
      `ilmchain-payroll-${ui.prMonth || "all"}.csv`,
      [
        ["Payslip", "Staff", "Role", "Month", "Base (PKR)", "Allowances", "Bonus", "Absent Days", "Att. Deduction", "Other Deduction", "Net Payable", "Status", "Paid Date"],
        ...list.map((p) => {
          const s = v.getStaff(p.staff_id);
          return [
            p.id,
            s?.name ?? p.staff_id,
            s?.role ?? "",
            monthLabel(p.month),
            p.baseSalary,
            p.allowances,
            p.bonus,
            p.absentDays,
            p.attendanceDeduction,
            p.otherDeduction,
            p.netPayable,
            p.status,
            p.paidDate ?? "",
          ];
        }),
      ],
      `Payroll exported (${list.length} payslips).`
    );

  const pdf = () =>
    sgPDF(
      v,
      "Staff Payroll Register",
      `${prMo ? monthLabel(prMo) : "All Months"} · ${list.length} payslips`,
      ["Payslip", "Staff", "Role", "Base + Allow.", "Absent", "Deductions", "Net Payable", "Status"],
      list.map((p) => {
        const s = v.getStaff(p.staff_id);
        return [
          p.id,
          s?.name ?? p.staff_id,
          s?.role ?? "",
          money(p.baseSalary + p.allowances + p.bonus),
          `${p.absentDays}d`,
          money(p.attendanceDeduction + p.otherDeduction),
          money(p.netPayable),
          p.status,
        ];
      })
    );

  const row = (p: PayrollSlip) => {
    const s = v.getStaff(p.staff_id)!;
    const totalDed = p.attendanceDeduction + p.otherDeduction;
    const payableDays = Math.max(0, p.workingDays - p.absentDays);
    return (
      <tr key={p.id}>
        <td className="nw">
          <button type="button" className="btn-link mono" onClick={() => open({ kind: "payslip", id: p.id })}>
            {p.id}
          </button>
          <div className="cell-sub">{monthLabel(p.month)}</div>
        </td>
        <td>
          <Person name={s.name} sub={s.assignment.trim().toLowerCase() === s.role.toLowerCase() ? s.role : `${s.role} · ${s.assignment}`} />
        </td>
        <td className="r nw">
          {money(p.baseSalary + p.allowances)}
          <div className="cell-sub">
            Base {money(p.baseSalary)}
            {p.allowances ? ` + ${money(p.allowances)}` : ""}
          </div>
        </td>
        <td className="nw">
          <span className="num strong">
            {payableDays}/{p.workingDays}d
          </span>
          {p.absentDays > 0 ? (
            <div className="cell-sub" style={{ color: "var(--crimson)" }}>
              {p.absentDays} absent
            </div>
          ) : (
            <div className="cell-sub">Full attendance</div>
          )}
        </td>
        <td className="r nw">
          {totalDed ? `− ${money(totalDed)}` : <span className="muted">—</span>}
          {p.bonus ? (
            <div className="cell-sub" style={{ color: "var(--emerald)" }}>
              + {money(p.bonus)} bonus
            </div>
          ) : null}
        </td>
        <td className="r nw strong">{money(p.netPayable)}</td>
        <td>
          <Badge kind={PAY_K[p.status]}>{p.status}</Badge>
          {p.paidDate ? <div className="cell-sub">{fdate(p.paidDate)}</div> : null}
        </td>
        <td className="r nw">
          <div className="row-acts">
            <button
              type="button"
              className="icon-btn"
              title="View / print payslip"
              aria-label={`Payslip ${p.id}`}
              onClick={() => open({ kind: "payslip", id: p.id })}
            >
              <Icon name="printer" size={15} />
            </button>
            {p.status !== "Paid" && !v.isSelf(p.staff_id) ? (
              <>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => open({ kind: "edit-payslip", id: p.id })}
                >
                  <Icon name="sliders" size={13} />
                  Edit
                </button>
                {p.status === "Approved" ? (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => open({ kind: "pay-slip", ids: [p.id] })}
                  >
                    <Icon name="wallet" size={13} />
                    Pay
                  </button>
                ) : null}
              </>
            ) : null}
          </div>
        </td>
      </tr>
    );
  };

  return (
    <>
      <AcHead
        v={v}
        title="Staff Payroll"
        sub="Monthly teacher and staff payroll, attendance-linked deductions, disbursement, and printable payslips."
        actions={
          <>
            {exportBtn}
            <button type="button" className="btn" onClick={csv}>
              <Icon name="download" size={14} />
              CSV
            </button>
            <button type="button" className="btn" onClick={pdf}>
              <Icon name="file" size={14} />
              PDF
            </button>
            {approvedIds.length ? (
              <button
                type="button"
                className="btn"
                onClick={() => open({ kind: "pay-slip", ids: approvedIds })}
              >
                <Icon name="wallet" size={14} />
                Pay Approved ({approvedIds.length})
              </button>
            ) : null}
            {genBtn}
          </>
        }
      />
      {tabBar}
      <div className="stats mb">
        <StatClick onClick={() => setUi({ prStatus: "all" })}>
          <AdStat
            label="Total net payroll"
            value={money(totNet)}
            sub={`${list.length} payslip${list.length === 1 ? "" : "s"} · ${prMo ? monthLabel(prMo) : "All months"}`}
          />
        </StatClick>
        <StatClick onClick={() => setUi({ prStatus: "Paid" })}>
          <AdStat
            label="Disbursed (Paid)"
            value={money(totPaid)}
            sub={`${countStatus("Paid")} paid · ${totNet ? Math.round((totPaid / totNet) * 100) : 0}% complete`}
          />
        </StatClick>
        <StatClick onClick={() => setUi({ prStatus: "Approved" })}>
          <AdStat
            label="Pending disbursement"
            value={money(totPending)}
            sub={`${countStatus("Approved")} approved · ${countStatus("Draft")} draft`}
          />
        </StatClick>
        <StatClick onClick={() => setUi({ prStatus: "all" })}>
          <AdStat
            label="Attendance deductions"
            value={money(totAttDed)}
            sub={`${list.filter((p) => p.absentDays > 0).length} staff with absent days`}
          />
        </StatClick>
      </div>
      <div className="card">
        <div className="toolbar" style={{ flexWrap: "wrap", gap: 8 }}>
          <Segx
            opts={(["all", "Paid", "Approved", "Draft"] as const).map(
              (k) => [k, `${k === "all" ? "All" : k} (${countStatus(k)})`] as [string, string]
            )}
            cur={ui.prStatus}
            onPick={(x) => setUi({ prStatus: x })}
          />
          <SearchSelect
            name="prRole"
            compact
            opts={[["all", "All roles"], ...ROLES]}
            value={ui.prRole}
            onChange={(val) => setUi({ prRole: val })}
            aria-label="Filter by role"
          />
          <DateWrap
            type="month"
            title="Filter payroll by month"
            ariaLabel="Filter payroll by month"
            width={148}
            value={prMo}
            label={prMo ? monthLabel(prMo) : "Select Month"}
            onChange={(x) => setUi({ prMonth: x || "all" })}
          />
          <div className="search">
            <Icon name="search" size={15} />
            <input
              type="search"
              placeholder="Search staff or payslip…"
              value={ui.prQ}
              onChange={(e) => setUi({ prQ: e.target.value })}
              aria-label="Search payroll"
            />
          </div>
          {hasFilter ? (
            <button type="button" className="btn btn-sm btn-ghost" onClick={reset}>
              <Icon name="x" size={13} />
              Reset
            </button>
          ) : null}
          <span className="grow" />
          <span className="sm muted">
            {list.length} payslip{list.length === 1 ? "" : "s"}
          </span>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Payslip</th>
                <th>Staff Member</th>
                <th>Base + Allow.</th>
                <th>Attendance</th>
                <th>Ded. / Bonus</th>
                <th>Net Payable</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {list.length ? (
                list.map(row)
              ) : (
                <tr>
                  <td colSpan={8}>
                    <div className="empty-row">
                      No payslips match these filters. Click <strong>Generate Payroll</strong> to create monthly payslips.
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="card-foot">
          <span>{pf(`${list.length} payslips`)}</span>
          <span className="row" style={{ gap: 20 }}>
            <span>
              Net Total <strong>{money(totNet)}</strong>
            </span>
            <span>
              Paid <strong>{money(totPaid)}</strong>
            </span>
            <span>
              Pending <strong>{money(totPending)}</strong>
            </span>
          </span>
        </div>
      </div>
    </>
  );
}
