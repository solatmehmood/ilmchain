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
import { SearchSelect } from "@/components/design/SearchSelect";
import { SER, SER_DIM, colChart, donutChart, fdate, monthLabel, shortNum, tipAttr } from "@/lib/design/charts";
import { downloadCSV } from "@/lib/utils/format";
import { designToast } from "@/lib/design/toasts";
import { AdHead, AdStat, CardHead, DateWrap, Segx, kTick, money } from "@/components/admin/adKit";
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
  const [cat, setCat] = React.useState("all");
  const monthAll = all.filter(inM), opexM = monthAll.filter((x) => x.kind === "OpEx"), capexM = monthAll.filter((x) => x.kind === "CapEx");
  const ofType = (x: LedgerRow) => expType_ === "all" || x.kind === expType_;
  const catNames = [...new Set(all.filter(ofType).map((x) => x.category))].sort();
  const C = catNames.includes(cat) ? cat : "all";
  const inCat = (x: LedgerRow) => C === "all" || x.category === C;
  const q = expQ.trim().toLowerCase();
  const list = all
    .filter((x) => ofType(x) && inM(x) && inCat(x) && (!q || `${x.title} ${x.category} ${x.id} ${shortRef(x.id)} ${x.vendor ?? ""} ${x.invoiceNo ?? ""} ${x.subInfo ?? ""}`.toLowerCase().includes(q)))
    .sort((a, b) => b.date.localeCompare(a.date));

  // Trend: running costs by month (a month holding only an asset purchase would show an empty bar).
  const opexCat = opexRows.filter(inCat);
  const mOp = months
    .map((m) => [m, sum(opexCat.filter((x) => x.date.startsWith(m)))] as [string, number])
    .filter(([m, t]) => t > 0 || m === M)
    .slice(-12);
  const byCat: Record<string, number> = {};
  // Assets dwarf monthly bills in one pie, so "All" splits running costs only.
  const pieType = expType_ === "CapEx" ? "CapEx" : "OpEx";
  monthAll.filter((x) => x.kind === pieType).forEach((x) => (byCat[x.category] = (byCat[x.category] || 0) + x.amountPKR));
  const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
  const other = cats.slice(4).reduce((a, [, n]) => a + n, 0);
  const TINTS = [SER.a, SER.b, "var(--amber)", "var(--rose)", "var(--border-2)"];
  const segs = [...cats.slice(0, 4), ...(other ? [["Other", other] as [string, number]] : [])].map(([name, value], i) => ({ name, value, color: TINTS[i]! }));
  const count = (n: number) => `${n} record${n === 1 ? "" : "s"}`;
  const exportCSV = () => {
    downloadCSV(`ilmchain-expenses-${M}.csv`, [["Date", "Type", "Category", "Description", "Vendor", "Amount (PKR)", ...(isSupabaseConfigured() ? ["Payment Method", "Invoice No."] : [])], ...list.map((x) => [x.date, expType(x), x.category, x.title, x.vendor ?? "", x.amountPKR, ...(isSupabaseConfigured() ? [x.paymentMethod ?? "", x.invoiceNo ?? ""] : [])])]);
    designToast(`Expenses report exported (${list.length} records).`, "ok");
  };
  const pickMonth = (m: string) => setUi({ expMonth: m || "all" });

  return (
    <>
      <AdHead
        school={v.school}
        campus={v.campusName}
        title="Expenses And Assets"
        sub="Running costs and one-time purchases."
        actions={
          <>
            <button type="button" className="btn" onClick={exportCSV}>
              <Icon name="download" size={14} />
              Export
            </button>
            <button className="btn btn-primary" onClick={() => open({ kind: "add-expense" })}>
              <Icon name="plus" size={15} />
              Record Expense / Asset
            </button>
          </>
        }
      />
      <div className="pg-tabs">
        <Segx
          cur={expType_}
          onPick={(x) => setUi({ expType: x })}
          opts={[
            ["all", `All (${monthAll.length})`],
            ["OpEx", `Running costs (${opexM.length})`],
            ["CapEx", `One-time purchases (${capexM.length})`],
          ]}
        />
      </div>
      <div className="pg-filters mb">
        <DateWrap type="month" title="Pick the month and year" ariaLabel="Expense month" width={200} value={M === "all" ? "" : M} label={M === "all" ? "All months" : monthLabel(M)} onChange={pickMonth} />
        <SearchSelect compact opts={[["all", "All categories"], ...catNames.map((c): [string, string] => [c, c])]} value={C} onChange={setCat} aria-label="Category" />
        <div className="search">
          <Icon name="search" size={15} />
          <input type="search" placeholder="Search expenses…" value={expQ} onChange={(e) => setUi({ expQ: e.target.value })} aria-label="Search expenses" />
        </div>
      </div>
      <div className="stats mb">
        <AdStat label="Running costs" value={ready ? money(sum(opexM)) : "—"} sub={ready ? `${count(opexM.length)} · ${mLbl}` : notReady} />
        <AdStat label="One-time purchases" value={ready ? money(sum(capexM)) : "—"} sub={ready ? `${count(capexM.length)} · ${mLbl}` : notReady} />
        <AdStat label="Total spend" value={ready ? money(sum(monthAll)) : "—"} sub={ready ? `All types · ${mLbl}` : notReady} />
      </div>
      <div className="ad-ov-main mb">
        <div className="card">
          <CardHead icon="chart" tone="t-amber" title="Running costs by month" sub="Click a bar to view that month" />
          <div className="card-body">
            {mOp.some(([, t]) => t) ? (
              <Chart
                svg={colChart({
                  w: 760,
                  labels: mOp.map(([m]) => MON[+m.slice(5) - 1]!),
                  series: [{ name: "Running costs", color: SER.a, data: mOp.map((x) => x[1]) }],
                  fmt: money,
                  tickFmt: kTick,
                  barColor: (i) => (M === "all" || mOp[i]![0] === M ? SER.a : SER_DIM),
                  hitAttrs: (i) => `data-exp-month="${mOp[i]![0]}" style="cursor:pointer"`,
                  tips: (i) => tipAttr(monthLabel(mOp[i]![0]), [[SER.a, "Running costs", money(mOp[i]![1])], ["", "Records", String(opexCat.filter((x) => x.date.startsWith(mOp[i]![0])).length)]]),
                  valueLabels: (i) => shortNum(mOp[i]![1]),
                  aria: "Running costs by month",
                })}
                onClick={(e) => {
                  const m = (e.target as Element).closest?.("[data-exp-month]")?.getAttribute("data-exp-month");
                  if (m) pickMonth(m);
                }}
              />
            ) : (
              <div className="empty-row">No running costs recorded.</div>
            )}
          </div>
        </div>
        <div className="card">
          <CardHead icon="layers" tone="t-blue" title={pieType === "CapEx" ? "Purchases by category" : "Running costs by category"} sub={mLbl} />
          <div className="card-body">
            {segs.length ? (
              <div dangerouslySetInnerHTML={{ __html: donutChart(segs, cats.length, cats.length === 1 ? "category" : "categories", "Spending by category", 148, shortNum) }} />
            ) : (
              <div className="empty-row">No records in this period.</div>
            )}
          </div>
        </div>
      </div>
      <div className="card">
        <CardHead icon="receipt" tone="t-amber" title="Records" sub={`${count(list.length)} · ${money(sum(list))}`} />
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Description</th>
                <th>Vendor</th>
                <th>Type</th>
                <th className="r">Amount</th>
                <th aria-label="View" />
              </tr>
            </thead>
            <tbody id="exp-body">
              {list.length ? (
                list.map((x) => {
                  const cx = expType(x) === "CapEx";
                  return (
                    <tr className="clickable" key={x.id} onClick={() => open({ kind: "expense", id: x.id })}>
                      <td className="nw">{fdate(x.date)}</td>
                      <td>
                        <div className="cat-cell">
                          <span className={`h-ic ${cx ? "t-blue" : "t-amber"}`}>
                            <Icon name={CAT_IC[x.category] || "receipt"} size={14} />
                          </span>
                          <span style={{ textAlign: "left" }}>
                            <div className="strong">{x.title}</div>
                            <div className="cell-sub">{x.category}</div>
                          </span>
                        </div>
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
                      <td className="r">
                        <button type="button" className="btn btn-sm btn-ghost" title="View record" aria-label="View record">
                          <Icon name="eye" size={14} />
                        </button>
                      </td>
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
