"use client";

/**
 * Accountant Fees And Challans. App-only layout since 2026-12-26 (user): head, tabs, cards, filter row, table.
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
import { AcHead, AdStat, DateWrap, Segx, StatClick, chList, fshort, money, pf, sgCSV } from "@/components/accountant/acKit";
import { cBal, cTotal, FEE_K, feeSt, gradeNum, isOverdue, useAcUi, useAcView, useSubmit, dueOn } from "@/components/accountant/acUi";
import type { FeeChallan } from "@/lib/types/domain";
import { GRADE_KEYS } from "@/components/admin/AdminOverview";

export function FeesChallansView() {
  const v = useAcView();
  const { ui, setUi, open, guard } = useAcUi();
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [removeBusy, runRemove] = useSubmit();
  const tab = ui.chTab;
  const [part, setPart] = useState("fees");
  const pol = v.policy;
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
  if (tab === "structure") {
    const grades = v.classFees.slice().sort((a, b) => GRADE_KEYS.indexOf(a.grade) - GRADE_KEYS.indexOf(b.grade));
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
          title="Fee Structure And Rules"
          sub="Monthly class fees, discounts and extra charges."
          actions={
            <button type="button" className="btn" onClick={() => setUi({ chTab: "classes" })}>
              ← All Classes
            </button>
          }
        />
        <div className="pg-tabs">
          <div className="seg-pills">
            <Segx cur={part} onPick={setPart} opts={[["fees", "Class fees"], ["rules", "Discounts and fine"], ["acts", "Activity charges", acts.length]]} />
          </div>
          {part === "rules" ? (
            <button type="button" className="btn btn-sm" onClick={() => open({ kind: "policy" })}>
              <Icon name="edit" size={14} />
              Edit Rules
            </button>
          ) : part === "acts" ? (
            actBtn(true)
          ) : null}
        </div>
        {part === "fees" ? (
          <div className="card">
            <div className="table-wrap">
              <table className="table ac-ch">
                <thead>
                  <tr>
                    <th>Class</th>
                    <th>Tuition</th>
                    <th>Activity</th>
                    <th>Computer lab</th>
                    <th>Monthly total (PKR)</th>
                    <th aria-label="Edit" />
                  </tr>
                </thead>
                <tbody>
                  {grades.map((f) => (
                    <tr key={f.grade}>
                      <td className="strong nw">{f.grade}</td>
                      <td className="num">{f.tuition.toLocaleString("en-US")}</td>
                      <td className="num">{f.activity ? f.activity.toLocaleString("en-US") : <span className="muted">—</span>}</td>
                      <td className="num">{f.computer ? f.computer.toLocaleString("en-US") : <span className="muted">—</span>}</td>
                      <td className="num strong">{(f.tuition + f.activity + f.computer).toLocaleString("en-US")}</td>
                      <td>
                        <button type="button" className="icon-btn" title={`Edit ${f.grade} fee`} aria-label={`Edit ${f.grade} fee`} onClick={() => open({ kind: "edit-fee", id: f.grade })}>
                          <Icon name="edit" size={15} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : part === "rules" ? (
          <div className="ac-rules">
            {(
              [
                ["Sibling discount", `${pol.sibling}%`],
                ["Teacher or staff child", `${pol.staff}%`],
                ["Merit scholarship", `${pol.merit}%`],
                ["Reference discount", `${pol.reference}%`],
                ["Custom discount limit", `${pol.customMax}%`],
                ["Late payment fine", money(pol.lateFine)],
              ] as const
            ).map(([label, value]) => (
              <div className="card" key={label}>
                <span>{label}</span>
                <b>{value}</b>
              </div>
            ))}
          </div>
        ) : (
          <div className="card">
            {acts.length ? (
              <div className="table-wrap">
                <table className="table ac-ch">
                  <thead>
                    <tr>
                      <th>Activity</th>
                      <th>Class</th>
                      <th>Month</th>
                      <th>Amount</th>
                      <th aria-label="Remove" />
                    </tr>
                  </thead>
                  <tbody>
                    {acts.map((a) => (
                      <tr key={a.id}>
                        <td className="strong">{a.label}</td>
                        <td>{a.className === "All" ? "All Classes" : a.className}</td>
                        <td>{monthLabel(a.month)}</td>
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
              <div className="empty-row">No activity charges yet.</div>
            )}
          </div>
        )}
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
        return [c.id, s ? s.name : c.student_id, s ? s.className : "", monthLabel(c.month), dueOn(c), cTotal(c), c.paid, cBal(c), feeSt(c)];
      })],
      `Challans exported (${list.length} records).`
    );
  const row = (c: FeeChallan) => {
    const s = v.stu(c.student_id)!, b = cBal(c), ps = v.paymentsFor(c.id), st = feeSt(c);
    return (
      <tr key={c.id}>
        <td className="nw">
          <button className="btn-link mono" onClick={() => open({ kind: "voucher", id: c.id })}>
            {c.id}
          </button>
          <div className="cell-sub">{monthLabel(c.month)}</div>
        </td>
        <td>
          <div className="cell-title nw">{s.name}</div>
          <div className="cell-sub nw">
            {s.className} · {s.id}
          </div>
        </td>
        <td className="nw">
          {fdate(dueOn(c))}
          {isOverdue(c) ? <span className="overdue-tag">Overdue {daysBetween(dueOn(c), v.today)}d</span> : null}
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
        sub="Fee challans and their collection status."
        actions={
          <>
            <button type="button" className="btn" onClick={() => setUi({ chTab: "classes" })}>
              ← All Classes
            </button>
            <button type="button" className="btn" onClick={csv}>
              <Icon name="download" size={14} />
              Export
            </button>
            {bulkBtn}
          </>
        }
      />
      <div className="stats mb">
        <StatClick onClick={() => setUi({ chStatus: "all" })}>
          <AdStat label="Challans" value={<Tween k="ch-cnt" val={T.count} />} sub={chMo ? monthLabel(chMo) : "All months"} />
        </StatClick>
        <StatClick onClick={() => setUi({ chStatus: "all" })}>
          <AdStat label="Total billed" value={money(T.tot)} sub="Matching challans" />
        </StatClick>
        <StatClick onClick={() => setUi({ chStatus: "Paid" })}>
          <AdStat label="Collected" value={money(T.paid)} sub={`${T.tot ? Math.round((T.paid / T.tot) * 100) : 0}% of these vouchers' billing`} />
        </StatClick>
        <StatClick onClick={() => setUi({ chStatus: "Overdue" })}>
          <AdStat label="Outstanding" value={money(T.tot - T.paid)} sub={`${n("Overdue")} overdue · ${n("Due")} due`} />
        </StatClick>
      </div>
      <div className="pg-filters mb">
        <SearchSelect
          name="cls"
          compact
          opts={[["all", "All classes"], ...v.classLabels]}
          value={ui.chCls}
          onChange={(val) => setUi({ chCls: val })}
          aria-label="Filter by class"
        />
        <SearchSelect
          compact
          opts={(["all", "Paid", "Partial", "Due", "Overdue"] as const).map((k) => [k, `${k === "all" ? "All statuses" : k} (${n(k)})`] as [string, string])}
          value={ui.chStatus}
          onChange={(val) => setUi({ chStatus: val })}
          aria-label="Filter by status"
        />
        <DateWrap type="month" title="Filter challans by any month" ariaLabel="Filter challans by month" width={148} value={chMo} label={chMo ? monthLabel(chMo) : "Select Month"} onChange={(x) => setUi({ chMonth: x || "all" })} />
        <div className="search">
          <Icon name="search" size={15} />
          <input type="search" placeholder="Search challans…" value={ui.chQ} onChange={(e) => setUi({ chQ: e.target.value })} aria-label="Search challans" />
        </div>
        {hasChF ? (
          <button type="button" className="btn btn-sm btn-ghost" style={{ width: "auto" }} onClick={reset}>
            <Icon name="x" size={13} />
            Reset
          </button>
        ) : null}
      </div>
      <div className="card">
        <div className="table-wrap">
          <table className="table ac-ch">
            <thead>
              <tr>
                <th>Challan</th>
                <th>Student</th>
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
                  <td colSpan={8}>
                    <div className="empty-row">No challans match these filters.</div>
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
