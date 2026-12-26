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
} from "@/components/accountant/acKit";
import { SalaryRulesCard } from "@/components/accountant/SalaryRulesCard";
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

  const tabs: [string, string][] = [["run", "Monthly payroll"], ["salaries", "Salary structure"], ["rules", "Salary rules"]];
  const tabBar = (
    <div className="pg-tabs">
      <Segx cur={tab} onPick={(x) => setUi({ prTab: x as "run" | "salaries" | "rules" })} opts={tabs} />
    </div>
  );

  if (tab === "rules") {
    return (
      <>
        <AcHead v={v} title="Staff Payroll" sub="How salary is cut for absent and late days." />
        {tabBar}
        <SalaryRulesCard />
      </>
    );
  }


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
          sub="Monthly salary and bank details for each staff member."
          actions={
            <>
              <AdExportBtn
                onClick={() =>
                  sgCSV("ilmchain-salary-structure.csv", [
                    ["Staff", "Role", "Base (PKR)", "Allowances", "Default Deduction", "Deduction Type", "Working Days", "Bank", "Account"],
                    ...filteredStaff.map((x) => {
                      const c = v.getStaffSalary(x.id);
                      return [x.name, x.role, c?.baseSalary ?? "", c?.allowances ?? "", c?.defaultDeduction ?? "", c?.deductionType ?? "", c?.workingDaysPerMonth ?? "", c?.bankName ?? "", c?.bankAccount ?? ""];
                    }),
                  ], "Salary Structure Exported")
                }
              />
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
        <div className="pg-filters mb">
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
                placeholder="Search staff…"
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
          </div>
        <div className="card">
          <div className="table-wrap">
            <table className="table ac-ch ac-pay">
              <thead>
                <tr>
                  <th>Staff member</th>
                  <th>Monthly salary</th>
                  <th>Deduction</th>
                  <th>Bank account</th>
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
                          <Person name={s.name} sub={s.assignment.trim().toLowerCase() === s.role.toLowerCase() ? s.role : `${s.role} · ${s.assignment}`} />
                        </td>
                        <td className="nw">
                          {cfg ? <b className="strong">{money(base + allow)}</b> : <span className="muted">Not set</span>}
                          {allow ? <div className="cell-sub">{money(base)} + {money(allow)}</div> : null}
                        </td>
                        <td className="nw">
                          {ded ? `− ${money(ded)}` : <span className="muted">—</span>}
                          <div className="cell-sub">{ded && cfg?.deductionType ? cfg.deductionType : `${wd} working days`}</div>
                        </td>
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
                    <td colSpan={5}>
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


  const row = (p: PayrollSlip) => {
    const s = v.getStaff(p.staff_id)!;
    const totalDed = p.attendanceDeduction + p.otherDeduction;
    // What is being cut: the payslip note, else the type set in Salary Structure.
    const dedFor = p.deductionNote || (p.otherDeduction ? v.getStaffSalary(p.staff_id)?.deductionType : "") || (p.attendanceDeduction ? "Absent days" : "");
    return (
      <tr key={p.id}>
        <td>
          <Person name={s.name} sub={s.assignment.trim().toLowerCase() === s.role.toLowerCase() ? s.role : `${s.role} · ${s.assignment}`} />
        </td>
        <td className="nw">
          {money(p.baseSalary + p.allowances)}
          <div className="cell-sub">{p.absentDays > 0 ? `${p.absentDays} of ${p.workingDays} days absent` : "Full attendance"}</div>
        </td>
        <td className="nw">
          {totalDed ? `− ${money(totalDed)}` : <span className="muted">—</span>}
          {totalDed && dedFor ? <div className="cell-sub">{dedFor}</div> : null}
          {p.bonus ? <div className="cell-sub">+ {money(p.bonus)} bonus</div> : null}
        </td>
        <td className="nw">
          <b className="strong">{money(p.netPayable)}</b>
          {prMo ? null : <div className="cell-sub">{monthLabel(p.month)}</div>}
        </td>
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
              <button type="button" className="btn btn-sm btn-primary" onClick={() => open({ kind: "edit-payslip", id: p.id })}>
                <Icon name="wallet" size={13} />
                Pay
              </button>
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
        sub="Generate, approve and pay monthly salaries."
        actions={
          <>
            <button type="button" className="btn" onClick={csv}>
              <Icon name="download" size={14} />
              Export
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
      <div className="pg-filters mb">
          <div className="seg-pills">
            <Segx
              opts={(["all", "Paid", "Approved", "Draft"] as const).map((k) => [k, `${k === "all" ? "All" : k} (${countStatus(k)})`] as [string, string])}
              cur={ui.prStatus}
              onPick={(x) => setUi({ prStatus: x })}
            />
          </div>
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
              placeholder="Search staff…"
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
      </div>
      <div className="card">
        <div className="table-wrap">
          <table className="table ac-ch ac-pay ac-run">
            <thead>
              <tr>
                <th>Staff member</th>
                <th>Salary</th>
                <th>Deductions</th>
                <th>Net payable</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {list.length ? (
                list.map(row)
              ) : (
                <tr>
                  <td colSpan={6}>
                    <div className="empty-row">
                      No payslips match these filters. Click <strong>Generate Payroll</strong> to create monthly payslips.
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="card-foot">{pf(`${list.length} payslips`)}</div>
      </div>
    </>
  );
}
