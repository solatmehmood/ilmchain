"use client";

/**
 * Accountant Fees And Challans — exact port of design P['ac-challans'] (accountant-locked.html):
 * Challan Register tab (ui.chTab 'challans') and Fee Structure And Rules tab (ui.chTab 'structure').
 */

import React, { useState } from "react";
import { ConfirmPopup } from "@/components/design/ConfirmPopup";
import { Icon } from "@/components/design/Icon";
import { SearchSelect } from "@/components/design/SearchSelect";
import { Badge, Tween } from "@/components/design/kit";
import { daysBetween, fdate, monthLabel } from "@/lib/design/charts";
import { designToast } from "@/lib/design/toasts";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { AcHead, AdExportBtn, AdStat, DateWrap, Segx, StatClick, chList, fshort, money, pf, runExport, sgCSV, sgPDF } from "@/components/accountant/acKit";
import { cBal, cTotal, FEE_K, feeSt, gradeNum, issuedOf, isOverdue, useAcUi, useAcView, useSubmit } from "@/components/accountant/acUi";
import type { FeeChallan } from "@/lib/types/domain";

export function FeesChallansView() {
  const v = useAcView();
  const { ui, setUi, open, guard, log } = useAcUi();
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [removeBusy, runRemove] = useSubmit();
  const tab = ui.chTab;
  const pol = v.policy;
  const exportBtn = <AdExportBtn onClick={() => runExport("challans", v, ui, log)} />;
  const bulkBtn = (
    <button type="button" className="btn btn-primary" onClick={() => open({ kind: "bulk" })}>
      <Icon name="file" size={14} />
      Generate Bulk Challans
    </button>
  );
  const actBtn = (primary: boolean) => (
    <button type="button" className={`btn btn-sm${primary ? " btn-primary" : ""}`} onClick={() => open({ kind: "activity" })}>
      <Icon name="plus" size={14} />
      Add Activity Charge
    </button>
  );
  const tabBar = (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 16, flexWrap: "wrap" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <button type="button" className={`btn btn-sm ${tab === "challans" ? "btn-primary" : ""}`} onClick={() => setUi({ chTab: "challans" })}>
          <Icon name="file" size={14} />
          Challan Register ({isSupabaseConfigured() ? chList(v, ui).length : v.challans.length})
        </button>
        <button type="button" className={`btn btn-sm ${tab === "structure" ? "btn-primary" : ""}`} onClick={() => setUi({ chTab: "structure" })}>
          <Icon name="sliders" size={14} />
          Fee Structure And Rules
        </button>
      </div>
      {actBtn(false)}
    </div>
  );

  if (tab === "structure") {
    const grades = v.classFees.slice().sort((a, b) => gradeNum(a.grade) - gradeNum(b.grade));
    const acts = v.monthlyActivities;
    const removeAct = (id: string) => {
      const item = acts.find((a) => a.id === id);
      if (!item) return;
      void runRemove(async () => {
        await v.removeMonthlyActivity(id);
        designToast(`Removed ${item.label} from ${monthLabel(item.month)} challans.`, "ok");
      });
    };
    return (
      <>
        <AcHead
          v={v}
          title="Fees And Challans"
          sub="Configure monthly class fees, concession rules, monthly activities, and manage challans."
          actions={
            <>
              {exportBtn}
              {bulkBtn}
            </>
          }
        />
        {tabBar}
        <div className="grid-2" style={{ alignItems: "start" }}>
          <div className="card">
            <div className="card-head">
              <div>
                <h3>
                  <span className="h-ic t-blue">
                    <Icon name="grid" size={15} />
                  </span>
                  Class Fee Structure
                </h3>
                <p>Monthly charges per student · PKR</p>
              </div>
            </div>
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Class</th>
                    <th>Tuition</th>
                    <th>Activity</th>
                    <th>Computer Lab</th>
                    <th>Monthly Total</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {grades.map((f) => (
                    <tr key={f.grade}>
                      <td className="strong nw">{f.grade}</td>
                      <td className="num">{f.tuition.toLocaleString("en-US")}</td>
                      <td className="num">{f.activity.toLocaleString("en-US")}</td>
                      <td className="num">{f.computer ? f.computer.toLocaleString("en-US") : <span className="muted">—</span>}</td>
                      <td className="num strong">{(f.tuition + f.activity + f.computer).toLocaleString("en-US")}</td>
                      <td>
                        <button type="button" className="btn btn-sm" onClick={() => open({ kind: "edit-fee", id: f.grade })}>
                          <Icon name="edit" size={14} />
                          Edit
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <div className="card">
            <div className="card-head">
              <div>
                <h3>
                  <span className="h-ic t-amber">
                    <Icon name="award" size={15} />
                  </span>
                  Discount And Concession Rules
                </h3>
                <p>Default percentages auto-applied at admission And billing</p>
              </div>
              <button type="button" className="btn btn-sm" onClick={() => open({ kind: "policy" })}>
                <Icon name="edit" size={14} />
                Edit Rules
              </button>
            </div>
            <div className="card-body">
              <div className="sum-line">
                <span>Sibling Discount</span>
                <span className="badge blue">{pol.sibling}% off</span>
              </div>
              <div className="sum-line">
                <span>Teacher / Staff Child</span>
                <span className="badge green">{pol.staff}% off</span>
              </div>
              <div className="sum-line">
                <span>Merit Scholarship</span>
                <span className="badge blue">{pol.merit}% off</span>
              </div>
              <div className="sum-line">
                <span>Reference-Based Discount</span>
                <span className="badge amber">{pol.reference}% off</span>
              </div>
              <div className="sum-line">
                <span>Custom Discount Cap</span>
                <span className="badge gray">Up to {pol.customMax}%</span>
              </div>
              <div className="sum-line total">
                <span>Late Payment Fine</span>
                <span>{money(pol.lateFine)} flat</span>
              </div>
              <p className="sm muted mt-s" style={{ marginBottom: 0 }}>
                Fine applies once a challan passes its due date unpaid. Active discounted students: <strong>{v.students.filter((s) => s.discount !== "None").length}</strong>.
              </p>
            </div>
          </div>
        </div>
        <div className="card" style={{ marginTop: 16 }}>
          <div className="card-head">
            <div>
              <h3>
                <span className="h-ic t-green">
                  <Icon name="calendar" size={15} />
                </span>
                Monthly Activities And Event Charges
              </h3>
              <p>One-off charges (e.g. Sports Week, Field Trip) auto-applied to all challans of the selected class And month</p>
            </div>
            {actBtn(true)}
          </div>
          {acts.length ? (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Activity / Event</th>
                    <th>Billing Month</th>
                    <th>Target Class</th>
                    <th>Amount (PKR)</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {acts.map((a) => (
                    <tr key={a.id}>
                      <td className="strong">{a.label}</td>
                      <td>{monthLabel(a.month)}</td>
                      <td>
                        <span className="badge blue">{a.className === "All" ? "All Classes" : a.className}</span>
                      </td>
                      <td className="num strong">{money(a.amount)}</td>
                      <td>
                        <button type="button" className="btn btn-sm" disabled={removeBusy} onClick={() => guard() && (isSupabaseConfigured() ? setConfirmId(a.id) : removeAct(a.id))}>
                          Remove
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="card-body">
              <p className="sm muted" style={{ margin: 0, textAlign: "center", padding: "12px 0" }}>
                No monthly event charges scheduled yet. Click <strong>+ Add Activity Charge</strong> to auto-apply an event fee (such as Sports Week) to an entire class.
              </p>
            </div>
          )}
        </div>
        {(() => {
          const item = acts.find((a) => a.id === confirmId);
          return item ? (
            <ConfirmPopup
              open
              onClose={() => setConfirmId(null)}
              onConfirm={() => {
                setConfirmId(null);
                removeAct(item.id);
              }}
              title="Remove activity charge"
              heading={`Remove ${item.label} (${money(item.amount)})?`}
              description={`It will be taken off every unpaid ${monthLabel(item.month)} voucher it was added to. Paid vouchers keep it.`}
              confirmLabel="Yes, Remove"
            />
          ) : null;
        })()}
      </>
    );
  }

  /* ---------- challan register ---------- */
  const list = chList(v, ui), all = chList(v, ui, true);
  const n = (st: string) => all.filter((c) => st === "all" || feeSt(c) === st).length;
  const T = { count: list.length, tot: list.reduce((a, c) => a + cTotal(c), 0), paid: list.reduce((a, c) => a + Math.min(c.paid, cTotal(c)), 0) };
  const chMo = ui.chMonth && ui.chMonth !== "all" ? ui.chMonth : "";
  const hasChF = !!chMo || ui.chCls !== "all" || ui.chStatus !== "all" || !!ui.chQ.trim();
  const reset = () => setUi({ chMonth: "all", chCls: "all", chStatus: "all", chQ: "" });
  const csv = () =>
    sgCSV(
      `ilmchain-challans-${ui.chMonth || "all"}.csv`,
      [["Challan ID", "Student", "Class", "Month", "Due Date", "Amount (PKR)", "Paid (PKR)", "Balance (PKR)", "Status"], ...list.map((c) => {
        const s = v.stu(c.student_id);
        return [c.id, s ? s.name : c.student_id, s ? s.className : "", monthLabel(c.month), c.dueDate, cTotal(c), c.paid, cBal(c), feeSt(c)];
      })],
      `Challans exported (${list.length} records).`
    );
  const pdf = () =>
    sgPDF(v, "Fee Challans Register", `${chMo ? monthLabel(chMo) : "All Months"} · ${list.length} challans`, ["Challan", "Student", "Class", "Month", "Due Date", "Amount", "Paid", "Balance", "Status"], list.map((c) => {
      const s = v.stu(c.student_id);
      return [c.id, s ? s.name : c.student_id, s ? s.className : "", monthLabel(c.month), fdate(c.dueDate), money(cTotal(c)), money(c.paid), money(cBal(c)), feeSt(c)];
    }));
  const row = (c: FeeChallan) => {
    const s = v.stu(c.student_id)!, b = cBal(c), ps = v.paymentsFor(c.id), st = feeSt(c);
    return (
      <tr key={c.id}>
        <td className="nw">
          <button className="btn-link mono" onClick={() => open({ kind: "voucher", id: c.id })}>
            {c.id}
          </button>
        </td>
        <td>
          <div className="cell-title nw">{s.name}</div>
          <div className="cell-sub nw">
            {s.className} · {s.id}
          </div>
        </td>
        <td className="nw">
          {monthLabel(c.month)}
          <div className="cell-sub">Issued {fshort(issuedOf(c))}</div>
        </td>
        <td className="nw">
          {fdate(c.dueDate)}
          {isOverdue(c) ? <span className="overdue-tag">Overdue {daysBetween(c.dueDate, v.today)}d</span> : null}
        </td>
        <td className="r nw">
          {money(cTotal(c))}
          {c.discountAmount ? <div className="cell-sub">− {money(c.discountAmount)} disc.</div> : null}
          {c.fine ? <div className="cell-sub">incl. {money(c.fine)} late fine</div> : null}
        </td>
        <td className="r nw">
          {money(Math.min(c.paid, cTotal(c)))}
          {ps.length ? <div className="cell-sub">{fshort(ps[ps.length - 1]!.date)}</div> : null}
        </td>
        <td className="r nw strong">{b ? money(b) : "—"}</td>
        <td>
          <Badge kind={FEE_K[st]}>{st}</Badge>
        </td>
        <td className="r nw">
          <div className="row-acts">
            {b > 0 ? (
              <button type="button" className="btn btn-sm" title="Record payment" onClick={() => open({ kind: "pay", id: c.id })}>
                <Icon name="wallet" size={13} />
                Collect
              </button>
            ) : null}
            {ps.length ? (
              <button className="icon-btn" onClick={() => open({ kind: "receipt", id: ps[ps.length - 1]!.id })} title={`Receipt ${ps[ps.length - 1]!.id}`} aria-label="Receipt">
                <Icon name="receipt" size={15} />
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
        title="Fees And Challans"
        sub="Issued fee challans, monthly collection status, and fee structure rules."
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
            {bulkBtn}
          </>
        }
      />
      {tabBar}
      <div className="stats mb">
        <StatClick onClick={() => setUi({ chStatus: "all" })}>
          <AdStat label="Challans" value={<Tween k="ch-cnt" val={T.count} />} sub={chMo ? monthLabel(chMo) : "All months"} />
        </StatClick>
        <StatClick onClick={() => setUi({ chStatus: "all" })}>
          <AdStat label="Total billed" value={money(T.tot)} sub="Across matching challans" />
        </StatClick>
        <StatClick onClick={() => setUi({ chStatus: "Paid" })}>
          <AdStat label="Collected" value={money(T.paid)} sub={`${T.tot ? Math.round((T.paid / T.tot) * 100) : 0}% collected`} />
        </StatClick>
        <StatClick onClick={() => setUi({ chStatus: "Overdue" })}>
          <AdStat label="Outstanding" value={money(T.tot - T.paid)} sub={`${n("Overdue")} overdue · ${n("Due")} due`} />
        </StatClick>
      </div>
      <div className="card">
        <div className="toolbar" style={{ flexWrap: "wrap", gap: 8 }}>
          <Segx
            opts={(["all", "Paid", "Partial", "Due", "Overdue"] as const).map((k) => [k, `${k === "all" ? "All" : k} (${n(k)})`] as [string, string])}
            cur={ui.chStatus}
            onPick={(x) => setUi({ chStatus: x })}
          />
          <SearchSelect
            name="cls"
            compact
            opts={[["all", "All classes"], ...v.classLabels]}
            value={ui.chCls}
            onChange={(val) => setUi({ chCls: val })}
            aria-label="Filter by class"
          />
          <DateWrap type="month" title="Filter challans by any month" ariaLabel="Filter challans by month" width={148} value={chMo} label={chMo ? monthLabel(chMo) : "Select Month"} onChange={(x) => setUi({ chMonth: x || "all" })} />
          <div className="search">
            <Icon name="search" size={15} />
            <input type="search" placeholder="Search student or challan…" value={ui.chQ} onChange={(e) => setUi({ chQ: e.target.value })} aria-label="Search challans" />
          </div>
          {hasChF ? (
            <button type="button" className="btn btn-sm btn-ghost" onClick={reset}>
              <Icon name="x" size={13} />
              Reset
            </button>
          ) : null}
          <span className="grow" />
          <span className="sm muted">
            {T.count} challan{T.count === 1 ? "" : "s"}
          </span>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Challan</th>
                <th>Student</th>
                <th>Month</th>
                <th>Due Date</th>
                <th>Amount</th>
                <th>Paid</th>
                <th>Balance</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody id="ch-body">
              {list.length ? (
                list.map(row)
              ) : (
                <tr>
                  <td colSpan={9}>
                    <div className="empty-row">No challans match these filters.</div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="card-foot" id="ch-foot">
          <span>{pf(`${T.count} challans`)}</span>
          <span className="row" style={{ gap: 20 }}>
            <span>
              Billed <strong>{money(T.tot)}</strong>
            </span>
            <span>
              Collected <strong>{money(T.paid)}</strong>
            </span>
            <span>
              Outstanding <strong>{money(T.tot - T.paid)}</strong>
            </span>
          </span>
        </div>
      </div>
    </>
  );
}
