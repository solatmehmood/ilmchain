"use client";

/**
 * School Admin · Expenses & Assets — exact port of design P['ad-expenses'] + expRowsHTML().
 * App expenses carry no type / vendor: every record is an operating expense (OpEx), vendor "—".
 */

import { shortRef } from "@/lib/utils/shortRef";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import React from "react";
import { Icon } from "@/components/design/Icon";
import { Chart } from "@/components/design/kit";
import { SER, SER_DIM, colChart, fdate, monthLabel, shortNum, tipAttr, tipHTML } from "@/lib/design/charts";
import { downloadCSV, exportPrintPDF } from "@/lib/utils/format";
import { designToast } from "@/lib/design/toasts";
import { AdExportBtn, AdHead, AdStat, DateWrap, Segx, StatClick, dlCSV, money } from "@/components/admin/adKit";
import { useAdminUi, useAdminView } from "@/components/admin/adminUi";
import type { CampusAsset, CampusExpense } from "@/lib/services/adminStore";

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const CAPEX_CATS = ["Furniture", "Computers & IT", "Lab Equipment", "Sports Equipment", "Vehicles", "Building Improvements", "IT & Labs", "Sports", "Facility"];
export const CAT_IC: Record<string, string> = {
  Electricity: "bolt", Internet: "wifi", "Kitchen & Supplies": "coffee", Water: "droplet", Stationery: "edit", "Maintenance & Repairs": "tool", "Transport Fuel": "truck",
  Utilities: "bolt", Maintenance: "tool", Supplies: "coffee", Events: "calendar", Salaries: "wallet",
  Furniture: "box", "Computers & IT": "monitor", "IT & Labs": "monitor", "Lab Equipment": "activity", "Sports Equipment": "flag", Sports: "flag", Vehicles: "truck", "Building Improvements": "building", Facility: "building",
};

interface LedgerRow {
  id: string;
  kind: "OpEx" | "CapEx";
  date: string;
  category: string;
  title: string;
  amountPKR: number;
  subInfo?: string;
  vendor?: string;
  paymentMethod?: string;
  invoiceNo?: string;
}

/** App expense / asset → design shape. */
export const expType = (x: Pick<LedgerRow, "kind"> | CampusExpense) =>
  ("kind" in x ? x.kind : "OpEx") as "OpEx" | "CapEx";

export function ExpensesAssetsView() {
  const { open, ui: U, setUi } = useAdminUi();
  const v = useAdminView();
  const ready = v.dataStatus === "ready";
  const notReady = v.dataStatus === "loading" ? "Loading…" : "Could not load";
  const opexRows: LedgerRow[] = v.expenses.map((x) => ({
    id: x.id,
    kind: "OpEx",
    date: x.date,
    category: x.category,
    title: x.title,
    amountPKR: x.amountPKR,
    vendor: x.vendor,
    paymentMethod: x.paymentMethod,
    invoiceNo: x.invoiceNo,
  }));
  const capexRows: LedgerRow[] = v.assets.map((a: CampusAsset) => ({
    id: a.id,
    kind: "CapEx",
    date: a.date ?? v.today,
    category: a.category,
    title: a.qty > 1 ? `${a.name} (×${a.qty})` : a.name,
    amountPKR: a.qty * a.valuePKR,
    subInfo: a.condition,
    vendor: a.vendor,
    paymentMethod: a.paymentMethod,
    invoiceNo: a.invoiceNo,
  }));
  const all: LedgerRow[] = [...opexRows, ...capexRows];
  const sum = (a: LedgerRow[]) => a.reduce((s, x) => s + x.amountPKR, 0);
  const months = [...new Set((isSupabaseConfigured() ? all : opexRows).map((x) => x.date.slice(0, 7)))].sort();
  const expType_ = U.expType || "all", expQ = U.expQ || "";
  const M = U.expMonth && (U.expMonth === "all" || months.includes(U.expMonth)) ? U.expMonth : "all";
  // Mock assets carry no date and count in every month; stored assets count in their purchase month.
  const inM = (x: LedgerRow) => M === "all" || (x.kind === "CapEx" && !isSupabaseConfigured()) || x.date.startsWith(M);
  const mLbl = M === "all" ? "session to date" : monthLabel(M);
  const monthAll = all.filter(inM), opexM = monthAll.filter((x) => expType(x) === "OpEx"), capexM = monthAll.filter((x) => expType(x) === "CapEx");
  const opexAll = opexRows;
  const q = expQ.trim().toLowerCase();
  const list = all.filter((x) => (expType_ === "all" || expType(x) === expType_) && inM(x) && (!q || `${x.title} ${x.category} ${x.id} ${shortRef(x.id)} ${x.vendor ?? ""} ${x.invoiceNo ?? ""} ${x.subInfo ?? ""}`.toLowerCase().includes(q)));
  const scope = monthAll.filter((x) => expType_ === "all" || expType(x) === expType_);
  const byCat: Record<string, number> = {};
  scope.forEach((x) => (byCat[x.category] = (byCat[x.category] || 0) + x.amountPKR));
  const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]).slice(0, 6), catMax = cats.length ? cats[0]![1] : 1, scopeSum = sum(scope) || 1;
  // The chart plots running costs only: months that hold just an asset purchase would show an empty bar.
  const mOp = months.map((m) => [m, sum(opexAll.filter((x) => x.date.startsWith(m)))] as [string, number]).filter(([m, t]) => t > 0 || m === M);
  let fourth: React.ReactNode;
  if (M === "all") fourth = <AdStat label="Monthly running cost average" value={money(sum(opexAll) / Math.max(1, new Set(opexAll.map((x) => x.date.slice(0, 7))).size))} sub="Session to date" />;
  else {
    const i = months.indexOf(M), prev = i > 0 ? months[i - 1]! : null, pv = prev ? sum(opexAll.filter((x) => x.date.startsWith(prev))) : 0, cv = sum(opexM);
    fourth = (
      <AdStat
        label="Change vs previous month"
        value={prev && pv ? `${cv >= pv ? "+" : "−"}${Math.abs(Math.round(((cv - pv) / pv) * 100))}%` : "—"}
        sub={prev ? `Running costs ${money(pv)} in ${monthLabel(prev)}` : "First month of the session"}
      />
    );
  }
  if (!ready) fourth = <AdStat label={M === "all" ? "Monthly running cost average" : "Change vs previous month"} value="—" sub={notReady} />;
  const customMo = M !== "all" ? M : "";
  const fList = all.filter((x) => inM(x) && (expType_ === "all" || expType(x) === expType_));
  const exportCSV = () => {
    downloadCSV(`ilmchain-expenses-${M}.csv`, [["Date", "Type", "Category", "Description", "Vendor", "Amount (PKR)", ...(isSupabaseConfigured() ? ["Payment Method", "Invoice No."] : [])], ...fList.map((x) => [x.date, expType(x), x.category, x.title, x.vendor ?? "", x.amountPKR, ...(isSupabaseConfigured() ? [x.paymentMethod ?? "", x.invoiceNo ?? ""] : [])])]);
    designToast(`Expenses report exported (${fList.length} records).`, "ok");
  };
  const exportPDF = () =>
    exportPrintPDF(
      "Expenses & Assets Report",
      `${M === "all" ? "Full Session" : monthLabel(M)} · ${expType_ === "all" ? "All expenses" : expType_ === "OpEx" ? "Running costs" : "One-time purchases"}`,
      ["Date", "Type", "Category", "Description", "Vendor", "Amount (PKR)", ...(isSupabaseConfigured() ? ["Payment Method", "Invoice No."] : [])],
      fList.map((x) => [fdate(x.date), expType(x), x.category, x.title, x.vendor ?? "", money(x.amountPKR), ...(isSupabaseConfigured() ? [x.paymentMethod ?? "", x.invoiceNo ?? ""] : [])])
    );
  const exportAll = () =>
    dlCSV(`expenses-${M}-${expType_}.csv`, [
      ["ID", "Date", "Type", "Category", "Description", "Vendor", "Amount", "Method", "Invoice", "Asset tag"],
      ...list.map((x) => [x.id, x.date, expType(x), x.category, x.title, x.vendor ?? "", x.amountPKR, x.paymentMethod ?? "", x.invoiceNo ?? "", ""]),
    ]);
  const typeLbl = expType_ === "all" ? "All records" : expType_ === "OpEx" ? "Running costs" : "One-time purchases";
  const pickMonth = (m: string) => setUi({ expMonth: m || "all" });

  return (
    <>
      <AdHead
        school={v.school}
        campus={v.campusName}
        title="Expenses And Assets"
        sub="Running costs (bills, stationery, repairs) and one-time purchases (furniture, computers), recorded separately."
        actions={
          <>
            {isSupabaseConfigured() ? null : <AdExportBtn onClick={exportAll} />}
            <button type="button" className="btn" onClick={exportCSV}>
              <Icon name="download" size={14} />
              CSV
            </button>
            <button type="button" className="btn" onClick={exportPDF}>
              <Icon name="file" size={14} />
              PDF
            </button>
            <button className="btn btn-primary" onClick={() => open({ kind: "add-expense" })}>
              <Icon name="plus" size={15} />
              Record Expense / Asset
            </button>
          </>
        }
      />
      <div className="card mb">
        <div className="toolbar" style={{ flexWrap: "wrap", gap: 10 }}>
          <Segx cur={months.slice(-3).includes(M) || M === "all" ? M : ""} onPick={pickMonth} opts={[["all", `All Session (${all.length})`], ...months.slice(-3).map((m) => [m, monthLabel(m)] as [string, string])]} />
          <DateWrap type="month" title="Filter expenses by any specific month" ariaLabel="Filter expenses by month" width={148} value={customMo} label={customMo ? monthLabel(customMo) : "Select Month"} onChange={pickMonth} />
          {M !== "all" ? (
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => pickMonth("")}>
              <Icon name="x" size={13} />
              All Months
            </button>
          ) : null}
          <span className="grow" />
          <span className="sm muted">
            Showing: <strong>{mLbl}</strong> · {monthAll.length} record{monthAll.length === 1 ? "" : "s"}
          </span>
        </div>
      </div>
      <div className="stats">
        <StatClick title="Filter running costs" onClick={() => setUi({ expType: "OpEx" })}>
          <AdStat label="Running costs" value={ready ? money(sum(opexM)) : "—"} sub={ready ? `${opexM.length} records · ${mLbl}` : notReady} />
        </StatClick>
        <StatClick title="Filter one-time purchases" onClick={() => setUi({ expType: "CapEx" })}>
          <AdStat label="One-time purchases" value={ready ? money(sum(capexM)) : "—"} sub={ready ? `${capexM.length} assets · ${mLbl}` : notReady} />
        </StatClick>
        <StatClick title="Show all expenses and assets" onClick={() => setUi({ expType: "all" })}>
          <AdStat label="Total spend" value={ready ? money(sum(monthAll)) : "—"} sub={ready ? `All types · ${mLbl}` : notReady} />
        </StatClick>
        <StatClick title="View all months summary" onClick={() => setUi({ expMonth: "all", expType: "all" })}>
          {fourth}
        </StatClick>
      </div>
      <div className="grid-2 mb">
        <div className="card">
          <div className="card-head">
            <div>
              <h3>
                <span className="h-ic t-amber">
                  <Icon name="layers" size={15} />
                </span>
                Spending by category
              </h3>
              <p>
                {typeLbl} · {mLbl}
              </p>
            </div>
          </div>
          <div className="card-body" style={{ paddingTop: 8, paddingBottom: 8 }}>
            {cats.length ? (
              cats.map(([c, val]) => {
                const cx = CAPEX_CATS.includes(c);
                return (
                  <div
                    className="cat-row"
                    key={c}
                    data-tip={tipHTML(c.replace(/&/g, "&amp;"), [["", cx ? "Asset purchases" : "Operating spend", money(val)], ["", "Share of total", `${Math.round((val / scopeSum) * 100)}%`], ["", "Records", String(scope.filter((x) => x.category === c).length)]])}
                  >
                    <span className={`h-ic ${cx ? "t-blue" : "t-amber"}`}>
                      <Icon name={CAT_IC[c] || "receipt"} size={14} />
                    </span>
                    <span className="nw" style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
                      {c}
                    </span>
                    <span className="bar">
                      <span style={{ width: `${(val / catMax) * 100}%`, background: cx ? "var(--blue)" : "var(--amber)" }} />
                    </span>
                    <span className="amt">
                      {money(val)}
                      <span>{Math.round((val / scopeSum) * 100)}%</span>
                    </span>
                  </div>
                );
              })
            ) : (
              <div className="empty-row">No {expType_ === "all" ? "" : `${expType_} `}records in {mLbl}.</div>
            )}
          </div>
        </div>
        <div className="card">
          <div className="card-head">
            <div>
              <h3>
                <span className="h-ic t-navy">
                  <Icon name="chart" size={15} />
                </span>
                Monthly operating spend
              </h3>
              <p>Running costs by month · click a bar to view that month</p>
            </div>
          </div>
          <div className="card-body">
            <Chart
              svg={colChart({
                labels: mOp.map(([m]) => MON[+m.slice(5) - 1]!),
                series: [{ name: "Running costs", color: SER.a, data: mOp.map((x) => x[1]) }],
                fmt: money,
                barColor: (i) => (M === "all" || mOp[i]![0] === M ? SER.a : SER_DIM),
                hitAttrs: (i) => `data-exp-month="${mOp[i]![0]}" style="cursor:pointer"`,
                tips: (i) => tipAttr(monthLabel(mOp[i]![0]), [[SER.a, "Operating spend", money(mOp[i]![1])], ["", "Records", String(opexAll.filter((x) => x.date.startsWith(mOp[i]![0])).length)], ["", "Click", "View this month"]]),
                valueLabels: (i) => shortNum(mOp[i]![1]),
                aria: "Operating expenses by month",
              })}
              onClick={(e) => {
                const m = (e.target as Element).closest?.("[data-exp-month]")?.getAttribute("data-exp-month");
                if (m) pickMonth(m);
              }}
            />
          </div>
        </div>
      </div>
      <div className="card">
        <div className="toolbar">
          <Segx
            cur={expType_}
            onPick={(x) => setUi({ expType: x })}
            opts={[
              ["all", <><Icon name="layers" size={13} />All</>],
              ["OpEx", <><Icon name="bolt" size={13} />Running costs</>],
              ["CapEx", <><Icon name="box" size={13} />One-time purchases</>],
            ]}
          />
          <span className="chip accent">
            <Icon name="calendar" size={12} />
            {" "}
            {M === "all" ? "All months" : monthLabel(M)}
          </span>
          <div className="search">
            <Icon name="search" size={15} />
            <input type="search" placeholder="Search expenses…" value={expQ} onChange={(e) => setUi({ expQ: e.target.value })} aria-label="Search expenses" />
          </div>
          <span className="grow" />
          <span className="sm muted" id="exp-count">
            {list.length} records · <strong className="sec">{money(sum(list))}</strong>
          </span>
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Category</th>
                <th>Description</th>
                <th>Vendor</th>
                <th>Type</th>
                <th className="r">Amount</th>
              </tr>
            </thead>
            <tbody id="exp-body">
              {list.length ? (
                list.map((x) => {
                  const cx = expType(x) === "CapEx";
                  return (
                    <tr className="clickable" key={x.id} onClick={() => open({ kind: "expense", id: x.id })}>
                      <td className="nw">
                        {fdate(x.date)}
                        <div className="cell-sub mono">{shortRef(x.id)}</div>
                      </td>
                      <td>
                        <div className="cat-cell">
                          <span className={`h-ic ${cx ? "t-blue" : "t-amber"}`}>
                            <Icon name={CAT_IC[x.category] || "receipt"} size={14} />
                          </span>
                          <span>{x.category}</span>
                        </div>
                      </td>
                      <td>
                        <div>{x.title}</div>
                      </td>
                      <td className="sec">{x.vendor || "—"}</td>
                      <td>
                        {cx ? (
                          <span className="tag capex">
                            <Icon name="box" size={12} />
                            {" "}One-time
                          </span>
                        ) : (
                          <span className="tag">
                            <Icon name="bolt" size={12} />
                            {" "}Running
                          </span>
                        )}
                      </td>
                      <td className="r nw strong">{money(x.amountPKR)}</td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={6}>
                    <div className="empty-row">No records match these filters.</div>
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
